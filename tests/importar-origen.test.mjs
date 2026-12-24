import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { transformRows } from '../scripts/importar/transformar.mjs';
import { PRODUCT_PAGE_LABEL, foundIn, pageText, proveOrigin, siblingTexts } from '../scripts/importar/origen.mjs';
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

test('el texto de la página sale solo de las claves con el texto del fabricante, una pieza por línea', () => {
  const text = pageText({
    url: 'https://fabricante-sintetico.example/p/1', fetchedAt: '2026-11-20T10:00:00Z', brandId: 'golden-eagle', lang: 'es-MX', status: 200,
    notes: 'Nota sintética del programa de descarga', raw: 'carpeta/sintetica.html', images: [{ role: 'main', url: 'https://fabricante-sintetico.example/foto.jpg', file: 'foto.jpg' }],
    title: 'Título™', codes: [{ label: 'Código', value: 'SIN-1' }], features: ['• Uno', 'Dos\nTres'], specs: [{ name: 'A', value: 'B' }],
    variants: [{ label: 'V', code: 'SIN-1-V', attributes: { Talla: 'Chica' } }], packaging: 'Caja sintética', documents: [{ label: 'Ficha', url: 'https://fabricante-sintetico.example/f.pdf' }],
  });
  // Cada pieza en su línea: también cada línea de las características (una línea con un salto dentro es una pieza).
  assert.equal(text, 'Título\nCódigo\nSIN-1\nUno\nDos Tres\nA\nB\nV\nSIN-1-V\nCaja sintética\nFicha');
});

test('los lectores que pegan lo que no es una pieza de la página detienen la importación', () => {
  const notes = 'Nota sintética que escribió el programa de descarga.';
  const withNotes = row({ notes, description: ['Párrafo sintético de la descripción larga.'] });
  const readers = {
    'la nota del programa de descarga como descripción': item => ({ ...item, summary: item.notes }),
    'el final del resumen pegado al primer párrafo de la descripción': item => ({ ...item, summary: `${item.summary} ${item.description[0]}`, description: [] }),
    'el título pegado a la etiqueta del código': item => ({ ...item, title: `${item.title} Código` }),
    'la última característica pegada al nombre de la primera fila': item => ({ ...item, features: [...item.features.slice(0, -1), `${item.features.at(-1)} Material`] }),
  };
  for (const [name, reader] of Object.entries(readers)) {
    const result = run([withNotes], reader);
    assert.equal(result.stops.length > 0, true, name);
    assert.match(result.stops.join('\n'), /La prueba de origen no encuentra/, name);
  }
  // Las mismas filas sin lector pasan.
  assert.deepEqual(run([withNotes]).stops, []);
});

test('la dirección de cada documento es una de las que lista la fila', () => {
  const listed = { label: 'Descargar', url: `${SITE}/fichas/ficha-sintetica-1.pdf` };
  const withDocument = row({ documents: [listed] });
  const extra = { documentLabels: { one: 'Ficha técnica del fabricante (PDF)', several: 'Ficha técnica del fabricante: {nombre} (PDF)' } };
  assert.deepEqual(run([withDocument], undefined, extra).stops, []);
  const moved = run([withDocument], item => ({ ...item, documents: [{ ...listed, url: `${SITE}/fichas/otra-ficha.pdf` }] }), extra);
  assert.match(moved.stops.join('\n'), /la dirección del documento 1 de golden-eagle-sin-100 .*«https:\/\/www\.goldeneagle\.com\.mx\/fichas\/otra-ficha\.pdf»/);
  // La misma página escrita de otra forma (diagonales repetidas, «www.») sí es la que lista la fila.
  const doubled = run([row({ documents: [{ ...listed, url: `${SITE}//fichas/ficha-sintetica-1.pdf` }] })], undefined, extra);
  assert.deepEqual(doubled.stops, []);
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

test('los códigos de lo bajado de la marca son los de todas sus filas: la descripción que nombra el de otra fila no se escribe', () => {
  const other = { url: `${SITE}/producto-sintetico/?p=2`, codes: [{ label: 'Código', value: 'SIN-200' }], title: 'Manga sintética para ensayos', summary: 'Manga sintética de taller. Otra frase sintética.' };
  const result = run([row({ summary: 'Guante sintético de taller, igual al SIN-200. Otra frase sintética.' }), row(other)]);
  assert.deepEqual(result.stops, []);
  const [first, second] = result.records.sort((a, b) => a.model.localeCompare(b.model));
  assert.equal(first.description, undefined);
  assert.equal(second.description, 'Manga sintética de taller. Otra frase sintética.');
});

test('una marca registrada entre dos letras es un espacio también en la prueba de origen', () => {
  const result = run([row({ summary: 'Guante Ensayo®Sintético para pruebas de taller.', features: ['Puño Prueba™Tejido', 'Línea sintética dos'] })]);
  assert.deepEqual(result.stops, []);
  const [record] = result.records;
  assert.equal(record.description, 'Guante Ensayo Sintético para pruebas de taller.');
  assert.deepEqual(record.characteristics, ['Puño Prueba Tejido', 'Línea sintética dos']);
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

test('un lector que une las líneas de una frase que la página partió pasa; uno que une dos líneas de una lista o dos que no están seguidas detiene la importación', () => {
  const split = row({ features: ['Línea sintética uno de', 'fibra gris', 'Línea sintética tres'] });
  const joined = run([split], item => ({ ...item, features: [`${item.features[0]} ${item.features[1]}`, item.features[2]] }));
  assert.deepEqual(joined.stops, []);
  assert.deepEqual(joined.records[0].characteristics, ['Línea sintética uno de fibra gris', 'Línea sintética tres']);
  const listed = run([row()], item => ({ ...item, features: [`${item.features[0]} ${item.features[1]}`, item.features[2]] }));
  assert.match(listed.stops.join('\n'), /«Línea sintética uno Línea sintética dos»/);
  const skipped = run([row()], item => ({ ...item, features: [`${item.features[0]} ${item.features[2]}`] }));
  assert.match(skipped.stops.join('\n'), /«Línea sintética uno Línea sintética tres»/);
});

test('un texto que cruza dos párrafos o dos líneas empieza donde empieza uno y termina donde termina otro o una frase', () => {
  const paragraphs = row({
    summary: '', description: ['Párrafo sintético uno que no se usa con solventes.', 'Apto para tareas generales del taller sintético.'],
    features: ['Línea sintética uno no apta para', 'cortes fuertes en ensayo'],
  });
  assert.deepEqual(run([paragraphs]).stops, []);
  // El final de un párrafo y el principio del siguiente.
  const crossed = run([paragraphs], item => ({ ...item, features: ['con solventes. Apto para tareas generales'] }));
  assert.match(crossed.stops.join('\n'), /la característica 1 de golden-eagle-sin-100 .*«con solventes\. Apto para tareas generales»/);
  // El final de una línea y el principio de la siguiente (que cambia el sentido).
  const lines = run([paragraphs], item => ({ ...item, features: ['apta para cortes'] }));
  assert.match(lines.stops.join('\n'), /la característica 1 de golden-eagle-sin-100 .*«apta para cortes»/);
  // Una línea entera y el principio de la siguiente, sin terminar una frase.
  const half = run([paragraphs], item => ({ ...item, features: ['Línea sintética uno no apta para cortes'] }));
  assert.match(half.stops.join('\n'), /«Línea sintética uno no apta para cortes»/);
  // La línea abierta sola, sin la que la sigue.
  const open = run([paragraphs], item => ({ ...item, features: ['Línea sintética uno no apta para'] }));
  assert.match(open.stops.join('\n'), /«Línea sintética uno no apta para»/);
  // Dos párrafos enteros que terminan su frase: son dos piezas, no una frase partida.
  const twoParagraphs = run([paragraphs], item => ({ ...item, features: [`${item.description[0]} ${item.description[1]}`] }));
  assert.match(twoParagraphs.stops.join('\n'), /«Párrafo sintético uno que no se usa con solventes\. Apto para tareas generales del taller sintético\.»/);
  // Líneas seguidas y enteras, unidas por un lector (la página partió una frase): pasa.
  const whole = run([paragraphs], item => ({ ...item, features: [`${item.features[0]} ${item.features[1]}`] }));
  assert.deepEqual(whole.stops, []);
  // Las frases del principio de párrafos seguidos, hasta el final de una frase: pasa (así se arma una descripción).
  const opening = run([row({ summary: '', description: ['Guante sintético de fibra de', 'prueba gris. Segunda frase sintética del párrafo.'] })],
    item => ({ ...item, description: [`${item.description[0]} ${item.description[1]}`] }));
  assert.deepEqual(opening.stops, []);
  assert.equal(opening.records[0].description, 'Guante sintético de fibra de prueba gris. Segunda frase sintética del párrafo.');
});

test('una especificación se prueba como par: su nombre y su valor son de la misma fila de la página', () => {
  const table = row({ specs: [{ name: 'Material', value: 'Fibra sintética' }, { name: 'Color', value: 'Gris de prueba' }] });
  assert.deepEqual(run([table]).stops, []);
  const swapped = run([table], item => ({ ...item, specs: [{ name: 'Material', value: 'Gris de prueba' }, { name: 'Color', value: 'Fibra sintética' }] }));
  assert.match(swapped.stops.join('\n'), /la especificación «Material» \(su nombre y su valor de una misma fila\) de golden-eagle-sin-100 .*«Material: Gris de prueba»/);
  assert.match(swapped.stops.join('\n'), /«Color: Fibra sintética»/);
  // El nombre y el valor enteros de una misma fila: no basta otra fila que los lleve dentro.
  const longer = row({ specs: [{ name: 'Material', value: 'Gris de prueba' }, { name: 'Color', value: 'Fibra sintética' }, { name: 'Material extra', value: 'Fibra sintética gruesa' }] });
  const inside = run([longer], item => ({ ...item, specs: [{ name: 'Material', value: 'Fibra sintética' }] }));
  assert.match(inside.stops.join('\n'), /la especificación «Material» \(su nombre y su valor de una misma fila\) de golden-eagle-sin-100 .*«Material: Fibra sintética»/);
});

test('una variante se prueba como par: su etiqueta y su código son de la misma opción de la página', () => {
  const options = row({ variants: [{ label: 'Chica sintética', code: 'SIN-100-CH' }, { label: 'Grande sintética', code: 'SIN-100-GR' }] });
  assert.deepEqual(run([options]).stops, []);
  const swapped = run([options], item => ({ ...item, variants: [{ label: 'Chica sintética', code: 'SIN-100-GR' }, { label: 'Grande sintética', code: 'SIN-100-CH' }] }));
  assert.match(swapped.stops.join('\n'), /la variante 1 \(su etiqueta y su código de una misma opción\) de golden-eagle-sin-100 .*«Chica sintética · SIN-100-GR»/);
  // Una etiqueta del diccionario vale para la etiqueta publicada de su misma opción, no para la de otra.
  const dictionary = { variantLabels: { 'Chica sintética': 'Chica' } };
  assert.deepEqual(run([options], undefined, dictionary).stops, []);
  const moved = run([options], item => ({ ...item, variants: [{ label: 'Chica sintética', code: 'SIN-100-GR' }] }), dictionary);
  assert.match(moved.stops.join('\n'), /«Chica · SIN-100-GR»/);
  // La etiqueta entera de la opción de su código: otra etiqueta que está dentro de ella no es la suya.
  const sizes = row({ variants: [{ label: 'Extra Grande', code: 'SIN-100-XG' }, { label: 'Grande', code: 'SIN-100-G' }] });
  assert.deepEqual(run([sizes]).stops, []);
  const shorter = run([sizes], item => ({ ...item, variants: [{ label: 'Grande', code: 'SIN-100-XG' }] }));
  assert.match(shorter.stops.join('\n'), /la variante 1 \(su etiqueta y su código de una misma opción\) de golden-eagle-sin-100 .*«Grande · SIN-100-XG»/);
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
  // El nombre publicado de un documento va entero (o sin su «.pdf»), y el código de una variante es el de una opción.
  assert.deepEqual(failures({ documents: [{ label: 'Ficha técnica del fabricante: Manual (PDF)', url: `${SITE}/fichas/manual.pdf` }] }), ['el documento 1: Ficha técnica del fabricante: Manual (PDF)']);
  assert.deepEqual(failures({ variants: [{ id: 'x', label: 'SIN-100', manufacturerCode: 'SIN-100' }] }), ['el código de la variante 1: SIN-100']);
  assert.deepEqual(failures({ documents: [{ label: 'Manual sintético', url: `${SITE}/fichas/manual.pdf` }] }, { documentLabels: undefined, documentLabelsAsPublished: true }), []);
  assert.deepEqual(failures({ documents: [{ label: PRODUCT_PAGE_LABEL, url: `${SITE}/fichas/manual.pdf` }] }), [`el documento 1: ${PRODUCT_PAGE_LABEL}`]);
  assert.deepEqual(failures({ image: { file: 'golden-eagle-sin-100.webp', alt: 'Foto de un guante', sourceUrl: URL, usageConfirmed: true } }), ['el texto alternativo de la foto: Foto de un guante']);
  // El sustantivo solo vale si es el de la configuración, y el código del nombre solo si es el de la ficha.
  assert.deepEqual(failures({}, { categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } } }), ['el nombre: Guante SIN-100']);
});

test('el sustantivo de un producto en la configuración (nouns) vale solo si está en su página', () => {
  // «Fibra» está en la página (en la tabla), sin distinguir mayúsculas; «Manga», no.
  assert.deepEqual(failures({ name: 'Fibra SIN-100' }, { nouns: { 'SIN-100': 'Fibra' } }), []);
  assert.deepEqual(failures({ name: 'FIBRA SIN-100' }, { nouns: { 'SIN-100': 'FIBRA' } }), []);
  assert.deepEqual(failures({ name: 'Manga SIN-100' }, { nouns: { 'SIN-100': 'Manga' } }), ['el nombre: Manga SIN-100']);
  // Por su página también.
  assert.deepEqual(failures({ name: 'Manga SIN-100' }, { nouns: { [URL]: 'Manga' } }), ['el nombre: Manga SIN-100']);
  // El sustantivo de otro producto no se excusa en este.
  assert.deepEqual(failures({ name: 'Manga SIN-100' }, { nouns: { 'SIN-200': 'Manga' } }), ['el nombre: Manga SIN-100']);
  // En el texto de una página hermana, sí; una palabra que solo contiene el sustantivo («Mangas»), no.
  const proof = (extra, extraSettings, siblings) => proveOrigin({ ...base, ...extra }, raw, { ...proofSettings, ...extraSettings }, siblings).map(failure => failure.text);
  assert.deepEqual(proof({ name: 'Manga SIN-100' }, { nouns: { 'SIN-100': 'Manga' } }, ['manga sintética de la familia']), []);
  assert.deepEqual(proof({ name: 'Manga SIN-100' }, { nouns: { 'SIN-100': 'Manga' } }, ['mangas sintéticas de la familia']), ['Manga SIN-100']);
});

test('el sustantivo antes del nombre publicado (nounsBeforeName): el nombre es el sustantivo, el título y el código; el sustantivo está en su página o en una hermana', () => {
  const settingsWith = nounsBeforeName => ({ categories: { 'Guantes sintéticos': { categoryIds: ['manos'] }, 'Mangas sintéticas': { categoryIds: ['manos'] } }, nounsBeforeName });
  const page = n => `${SITE}/producto-sintetico/?p=${n}`;
  const lineOnly = row({ title: 'Línea Sintética Pro', summary: 'Peto de ensayo de la línea. Otra frase sintética.' });
  // En su página («Peto», sin distinguir mayúsculas): el sustantivo, el título y el código.
  const own = run([lineOnly], undefined, settingsWith({ 'SIN-100': 'Peto' }));
  assert.deepEqual(own.stops, []);
  assert.equal(own.records[0].name, 'Peto Línea Sintética Pro SIN-100');
  // Por su página también.
  assert.equal(run([lineOnly], undefined, settingsWith({ [URL]: 'Peto' })).records[0].name, 'Peto Línea Sintética Pro SIN-100');
  // Solo en una página hermana (la que lleva su última categoría del fabricante), pasa; en una de otra familia, no.
  const sibling = categories => row({ url: page(2), codes: [{ label: 'Código', value: 'SIN-200' }], title: 'Otro producto sintético', categories, summary: 'Faja sintética de la familia. Otra frase sintética.' });
  const alone = row({ title: 'Línea Sintética Pro', summary: 'Frase sintética de ensayo. Otra frase sintética.' });
  const withSibling = run([alone, sibling(['Guantes sintéticos'])], undefined, settingsWith({ 'SIN-100': 'Faja' }));
  assert.deepEqual(withSibling.stops, []);
  assert.equal(withSibling.records.find(record => record.model === 'SIN-100').name, 'Faja Línea Sintética Pro SIN-100');
  const otherFamily = run([alone, sibling(['Mangas sintéticas'])], undefined, settingsWith({ 'SIN-100': 'Faja' }));
  assert.match(otherFamily.stops.join('\n'), /el nombre de golden-eagle-sin-100 .*«Faja Línea Sintética Pro SIN-100»/);
  // Un sustantivo que no está en ninguna parte detiene la importación.
  assert.match(run([lineOnly], undefined, settingsWith({ 'SIN-100': 'Overol' })).stops.join('\n'), /«Overol Línea Sintética Pro SIN-100»/);
  // Un lector que escribe el sustantivo sin la configuración se detiene: nada lo excusa.
  assert.match(run([lineOnly], item => ({ ...item, name: `Peto ${item.title}` }), settingsWith(undefined)).stops.join('\n'), /«Peto Línea Sintética Pro SIN-100»/);
});

test('un texto que cruza dos párrafos termina al final de uno o donde la página termina una frase, nunca en el punto de una cifra', () => {
  const paragraphs = row({ summary: '', description: ['Soporta una carga sintética de', '3.5 toneladas en uso continuo de ensayo. Segunda frase sintética.'] });
  assert.deepEqual(run([paragraphs]).stops, []);
  // Hasta el final de una frase de la página (el punto seguido de un espacio) o hasta el final del párrafo: pasa.
  for (const text of ['Soporta una carga sintética de 3.5 toneladas en uso continuo de ensayo.', 'Soporta una carga sintética de 3.5 toneladas en uso continuo de ensayo. Segunda frase sintética.']) {
    assert.deepEqual(run([paragraphs], item => ({ ...item, features: [text] })).stops, [], text);
  }
  // En el punto de «3.5»: no es el final de una frase.
  const cut = run([paragraphs], item => ({ ...item, features: ['Soporta una carga sintética de 3.'] }));
  assert.match(cut.stops.join('\n'), /la característica 1 de golden-eagle-sin-100 .*«Soporta una carga sintética de 3\.»/);
  // Ni en el punto de una abreviatura sin espacio después.
  const abbreviation = run([row({ summary: '', description: ['Gancho sintético de', 'acero No.5 para ensayo de carga.'] })], item => ({ ...item, features: ['Gancho sintético de acero No.'] }));
  assert.match(abbreviation.stops.join('\n'), /«Gancho sintético de acero No\.»/);
});

test('un texto que empieza a media línea y cruza a la siguiente detiene la importación: empieza donde empieza un párrafo o una línea', () => {
  const paragraphs = row({ summary: '', description: ['Soporta una carga sintética de', '3.5 toneladas en uso continuo de ensayo.'] });
  const middle = run([paragraphs], item => ({ ...item, features: ['carga sintética de 3.5 toneladas en uso continuo de ensayo.'] }));
  assert.match(middle.stops.join('\n'), /la característica 1 de golden-eagle-sin-100 .*«carga sintética de 3\.5 toneladas en uso continuo de ensayo\.»/);
  // Lo mismo con las líneas de las características.
  const lines = run([row({ features: ['Línea sintética uno no apta', 'para cortes fuertes en ensayo'] })], item => ({ ...item, features: ['uno no apta para cortes fuertes en ensayo'] }));
  assert.match(lines.stops.join('\n'), /«uno no apta para cortes fuertes en ensayo»/);
  // Un texto que empieza a media línea y que, medido desde el principio de la primera, terminaría justo al final de una
  // línea: solo la prueba de dónde empieza lo detiene.
  const sameLength = run([row({ features: ['Gris oscuro sintético', 'para ensayo de carga', 'fin.'] })], item => ({ ...item, features: ['oscuro sintético para ensayo de carga fin.'] }));
  assert.match(sameLength.stops.join('\n'), /«oscuro sintético para ensayo de carga fin\.»/);
});

test('cada línea del resumen es una pieza: un texto unido empieza donde empieza una línea y termina al final de una o donde termina una frase', () => {
  const summary = row({ summary: 'Primera frase sintética de la prueba.\nNo usar en ensayo con chispa.\nApto para frío sintético.', features: [] });
  // La descripción: las frases del principio del resumen, de una línea a la siguiente.
  const plain = run([summary]);
  assert.deepEqual(plain.stops, []);
  assert.equal(plain.records[0].description, 'Primera frase sintética de la prueba. No usar en ensayo con chispa. Apto para frío sintético.');
  // Líneas enteras y seguidas: pasa.
  assert.deepEqual(run([summary], item => ({ ...item, features: ['No usar en ensayo con chispa. Apto para frío sintético.'] })).stops, []);
  // El final de una línea y el principio de la siguiente: se detiene.
  const stitched = run([summary], item => ({ ...item, features: ['con chispa. Apto para frío sintético.'] }));
  assert.match(stitched.stops.join('\n'), /la característica 1 de golden-eagle-sin-100 .*«con chispa\. Apto para frío sintético\.»/);
  // Una línea entera y el principio de otra, sin llegar al final de una frase: se detiene.
  const half = run([summary], item => ({ ...item, features: ['No usar en ensayo con chispa. Apto para'] }));
  assert.match(half.stops.join('\n'), /«No usar en ensayo con chispa\. Apto para»/);
  // Una línea que la página partió a media frase sigue en la siguiente.
  const wrapped = run([row({ summary: 'Guante sintético de fibra gris para\nprueba de ensayos. Otra frase sintética.', features: [] })]);
  assert.deepEqual(wrapped.stops, []);
  assert.equal(wrapped.records[0].description, 'Guante sintético de fibra gris para prueba de ensayos. Otra frase sintética.');
});

test('un texto es una pieza entera, frases enteras de una pieza o el campo entero después de «:»; un corte dentro de una pieza detiene la importación', () => {
  const page = row({
    summary: 'Primera frase sintética de la prueba.\nNo usar en ensayo con chispa.\nApto para frío sintético.',
    features: ['Línea sintética uno de ensayo. Segunda frase de la línea.', 'Aplicación: No apta para taller sintético'],
    specs: [{ name: 'Uso', value: 'No apto para soldadura sintética' }, { name: 'Color', value: 'Gris de prueba' }],
    variants: [{ label: 'Extra Grande', code: 'SIN-100-XG' }, { label: 'Chica', code: 'SIN-100-CH' }],
  });
  assert.deepEqual(run([page]).stops, []);
  // Pasan: una frase entera de una pieza, el campo entero después de «:».
  for (const text of ['Segunda frase de la línea.', 'Línea sintética uno de ensayo.', 'No apta para taller sintético']) {
    assert.deepEqual(run([page], item => ({ ...item, features: [text] })).stops, [], text);
  }
  const stops = reader => run([page], reader).stops.join('\n');
  // El valor de una fila sin su primera palabra.
  assert.match(stops(item => ({ ...item, specs: [{ name: 'Uso', value: 'apto para soldadura sintética' }, item.specs[1]] })),
    /el valor de la especificación «Uso» de golden-eagle-sin-100 .*«apto para soldadura sintética»/);
  // El nombre de una fila cortado.
  assert.match(stops(item => ({ ...item, specs: [{ name: 'Us', value: 'No apto para soldadura sintética' }] })), /el nombre de la especificación «Us»/);
  // La etiqueta de una variante cortada, con su código.
  assert.match(stops(item => ({ ...item, variants: [{ label: 'Grande', code: 'SIN-100-XG' }, item.variants[1]] })), /la variante 1 de golden-eagle-sin-100 .*«Grande»/);
  // El principio de una línea, cortado antes de su final.
  assert.match(stops(item => ({ ...item, features: ['Línea sintética uno'] })), /la característica 1 de golden-eagle-sin-100 .*«Línea sintética uno»/);
  // Una línea del resumen sin su «No».
  assert.match(stops(item => ({ ...item, features: ['usar en ensayo con chispa.'] })), /«usar en ensayo con chispa\.»/);
  // El campo después de «:», sin su principio, o con lo de antes del «:» cortado.
  assert.match(stops(item => ({ ...item, features: ['apta para taller sintético'] })), /«apta para taller sintético»/);
  assert.match(stops(item => ({ ...item, features: ['ción: No apta para taller sintético'] })), /«ción: No apta para taller sintético»/);
  // Un código de la página cortado.
  assert.match(stops(item => ({ ...item, codes: [{ label: 'Código', value: 'SIN-10' }] })), /el código de golden-eagle-sin-10 .*«SIN-10»/);
});

test('una norma es una designación entera de la página o un elemento entero de una fila de normas, partida en sus comas', () => {
  const norms = row({ norms: ['NORMA-SINTÉTICA 100'], specs: [{ name: 'Norma', value: 'NORMA-SINTÉTICA 200, NORMA-SINTÉTICA 300' }] });
  const extra = { normSpecs: ['Norma'] };
  const result = run([norms], undefined, extra);
  assert.deepEqual(result.stops, []);
  assert.deepEqual(result.records[0].standards.map(standard => standard.text), ['NORMA-SINTÉTICA 100', 'NORMA-SINTÉTICA 200', 'NORMA-SINTÉTICA 300']);
  const cut = run([norms], item => ({ ...item, norms: ['NORMA-SINTÉTICA 10'] }), extra);
  assert.match(cut.stops.join('\n'), /la norma 1 de golden-eagle-sin-100 .*«NORMA-SINTÉTICA 10»/);
});

test('un campo después de «:» es entero solo si su rótulo no lleva una negación', () => {
  const page = row({
    summary: '', features: ['No recomendado para: soldadura sintética de arco', 'Advertencia: no resiste a: ácidos sintéticos de ensayo',
      'NUNCA usar con: chispa sintética', 'Sín forro: tela sintética de ensayo', 'Uso: tareas sintéticas de taller', 'Relación sintética 3:1 de ensayo',
      'Sin forro sintético. Color: gris sintético de ensayo'],
    norms: [], specs: [],
  });
  assert.deepEqual(run([page]).stops, []);
  const stops = text => run([page], item => ({ ...item, features: [text] })).stops.join('\n');
  // Pasan: el campo de un rótulo sin negación, también el que lleva la negación dentro del campo.
  // El rótulo empieza donde empieza su frase: la negación de la frase de antes no es del rótulo («Color»).
  for (const text of ['tareas sintéticas de taller', 'no resiste a: ácidos sintéticos de ensayo', 'gris sintético de ensayo']) assert.equal(stops(text), '', text);
  // Se detienen: el campo de un rótulo con «No», «no», «NUNCA» o «Sín», en cualquier caso y con o sin acento.
  for (const text of ['soldadura sintética de arco', 'ácidos sintéticos de ensayo', 'chispa sintética', 'tela sintética de ensayo']) {
    assert.match(stops(text), new RegExp(`la característica 1 de golden-eagle-sin-100 .*«${text}»`), text);
  }
  // Un «:» sin espacio después no abre un campo («3:1»).
  assert.match(stops('1 de ensayo'), /«1 de ensayo»/);
  // Una norma tomada del campo de un rótulo con negación también se detiene.
  const norm = run([row({ features: ['No cumple: NORMA-SINTÉTICA 900'], norms: [] })], item => ({ ...item, norms: ['NORMA-SINTÉTICA 900'] }));
  assert.match(norm.stops.join('\n'), /la norma 1 de golden-eagle-sin-100 .*«NORMA-SINTÉTICA 900»/);
});

test('una frase no empieza ni termina después de una abreviatura, de unos puntos suspensivos, dentro de una cifra ni en una pregunta que sigue', () => {
  const page = row({
    summary: '', norms: [], specs: [],
    features: ['No apto p. Soldadura sintética de ensayo.', 'Use la careta sintética modelo No. 5 en ensayo.', 'Apto para todo ensayo... excepto la soldadura sintética.',
      'Apto para todo ensayo sintético… salvo la chispa.', '¿Apto para chispa sintética? No.', 'Soporta 3.5 toneladas en uso sintético de ensayo.',
      'Advertencia: no resiste el ácido sintético.', 'Primera frase sintética. ¡Segunda frase sintética! Tercera frase sintética.'],
  });
  assert.deepEqual(run([page]).stops, []);
  const stops = text => run([page], item => ({ ...item, features: [text] })).stops.join('\n');
  for (const text of ['Soldadura sintética de ensayo.', 'Use la careta sintética modelo No.', '5 en ensayo.', 'Apto para todo ensayo...', 'excepto la soldadura sintética.',
    'Apto para todo ensayo sintético…', '¿Apto para chispa sintética?', 'No.', '5 toneladas en uso sintético de ensayo.', 'Advertencia:']) {
    assert.match(stops(text), /La prueba de origen no encuentra en la página bajada la característica 1/, text);
  }
  // Pasan: la pregunta con su respuesta (la pieza entera) y las frases que terminan en «.» o «!» seguidos de un espacio.
  for (const text of ['¿Apto para chispa sintética? No.', 'Primera frase sintética.', '¡Segunda frase sintética!', '¡Segunda frase sintética! Tercera frase sintética.']) {
    assert.equal(stops(text), '', text);
  }
});

test('una línea o un párrafo que sigue una frase que la página partió no es una pieza sola: solo unida a la línea donde empieza la frase', () => {
  const page = row({
    summary: 'Guante sintético que no\nes apto para soldadura sintética de arco.\nTercera línea sintética.',
    description: ['Guante sintético de ensayo NO', 'apto para chispa sintética', 'Use con careta sintética del', 'modelo No. 5 para ensayo de carga.'],
    features: ['Soporta una carga sintética de', '3.5 toneladas de ensayo'], norms: [], specs: [],
  });
  const plain = run([page]);
  assert.deepEqual(plain.stops, []);
  // Sin lector, la línea que sigue va unida a la suya también como característica.
  assert.deepEqual(plain.records[0].characteristics, ['Soporta una carga sintética de 3.5 toneladas de ensayo']);
  const stops = text => run([page], item => ({ ...item, features: [text] })).stops.join('\n');
  for (const text of ['es apto para soldadura sintética de arco.', 'Guante sintético que no', 'apto para chispa sintética', 'Guante sintético de ensayo NO',
    '3.5 toneladas de ensayo', 'Soporta una carga sintética de', 'es apto para soldadura sintética de arco. Tercera línea sintética.',
    'Use con careta sintética del modelo No.', 'Guante sintético de ensayo NO apto para chispa sintética Use con careta sintética del']) {
    assert.match(stops(text), /La prueba de origen no encuentra en la página bajada la característica 1/, text);
  }
  // Pasan: la frase entera, unida a la línea donde empieza, y las líneas enteras que siguen.
  for (const text of ['Guante sintético que no es apto para soldadura sintética de arco.', 'Guante sintético de ensayo NO apto para chispa sintética',
    'Guante sintético que no es apto para soldadura sintética de arco. Tercera línea sintética.', 'Use con careta sintética del modelo No. 5 para ensayo de carga.']) {
    assert.equal(stops(text), '', text);
  }
});

test('cada línea del resumen es su pieza: una línea sin punto seguida de una con mayúscula no se une a ella', () => {
  const page = row({ summary: 'Guante sintético gris\nNo usar con chispa sintética.', features: [], norms: [], specs: [] });
  assert.deepEqual(run([page]).stops, []);
  for (const text of ['Guante sintético gris', 'No usar con chispa sintética.']) {
    assert.deepEqual(run([page], item => ({ ...item, features: [text] })).stops, [], text);
  }
});

// Las reglas de las frases y de las líneas, en la prueba de origen y en lo que escribe el importador: las mismas. Las
// listas que se esperan se escriben aquí a mano: no salen del código que se prueba.
const NEGATIONS = ['no', 'ni', 'sin', 'nunca', 'jamás', 'tampoco', 'ningún', 'ninguna', 'ninguno', 'nada', 'excepto', 'salvo', 'prohibido', 'prohibida', 'prohibidos', 'prohibidas'];
const plainUpper = word => word.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase();
const capital = word => word[0].toUpperCase() + word.slice(1);
const withFeatures = features => row({ summary: '', features, norms: [], specs: [] });
const publish = text => item => ({ ...item, features: [text] });

test('cada palabra que niega deja sin campo a su rótulo, en cualquier forma, en la línea o cuando «:» termina la línea', () => {
  for (const word of NEGATIONS) {
    for (const form of [capital(word), plainUpper(word)]) {
      const same = run([withFeatures([`${form} recomendado para: soldadura sintética de arco`])], publish('soldadura sintética de arco'));
      assert.match(same.stops.join('\n'), /«soldadura sintética de arco»/, `${form}, en la línea`);
      const below = run([withFeatures([`${form} recomendado para:`, 'Soldadura sintética de arco'])], publish('Soldadura sintética de arco'));
      assert.match(below.stops.join('\n'), /«Soldadura sintética de arco»/, `${form}, «:» al final de la línea`);
    }
  }
  // Un rótulo que no niega da su campo, en la línea o en la siguiente.
  assert.deepEqual(run([withFeatures(['Recomendado para: soldadura sintética de arco'])], publish('soldadura sintética de arco')).stops, []);
  assert.deepEqual(run([withFeatures(['Recomendado para:', 'Soldadura sintética de arco'])], publish('Soldadura sintética de arco')).stops, []);
  // Sin lector, la línea que sigue a un rótulo que termina en «:» va unida a él.
  assert.deepEqual(run([withFeatures(['No recomendado para:', 'Soldadura sintética de arco'])]).records[0].characteristics, ['No recomendado para: Soldadura sintética de arco']);
});

test('una línea que termina en una palabra que niega sigue en la siguiente: la siguiente nunca es una pieza sola', () => {
  for (const word of NEGATIONS) {
    for (const form of [word, plainUpper(word)]) {
      const page = withFeatures([`Guante sintético de ensayo ${form}`, 'Protege contra chispa sintética.']);
      assert.match(run([page], publish('Protege contra chispa sintética.')).stops.join('\n'), /«Protege contra chispa sintética\.»/, form);
      assert.deepEqual(run([page]).records[0].characteristics, [`Guante sintético de ensayo ${form} Protege contra chispa sintética.`], form);
    }
  }
});

test('una línea sigue en la siguiente después de una coma, de «:», de un artículo, una preposición o una conjunción; si no, es un elemento de una lista', () => {
  for (const end of ['carga,', 'el', 'la', 'los', 'las', 'un', 'una', 'al', 'del', 'de', 'con', 'sin', 'para', 'por', 'en', 'hasta', 'contra', 'sobre', 'entre',
    'y', 'e', 'o', 'u', 'ni', 'pero', 'que', 'como', 'cuando', 'donde']) {
    const page = withFeatures([`Soporta una carga sintética ${end}`, '3.5 toneladas sintéticas.']);
    assert.match(run([page], publish('3.5 toneladas sintéticas.')).stops.join('\n'), /«3\.5 toneladas sintéticas\.»/, end);
    assert.deepEqual(run([page]).stops, [], end);
  }
  // Una línea que termina en otra palabra sigue en la siguiente si esta empieza con minúscula: la página partió la frase;
  // la siguiente sola no se publica.
  const lower = withFeatures(['Guante sintético gris', 'puño tejido de ensayo']);
  assert.deepEqual(run([lower]).records[0].characteristics, ['Guante sintético gris puño tejido de ensayo']);
  assert.match(run([lower], publish('puño tejido de ensayo')).stops.join('\n'), /«puño tejido de ensayo»/);
  // Si la siguiente empieza con mayúscula, es un elemento: queda sola. Una letra en mayúscula al final («Clase A») es el
  // nombre de una clase, no una preposición.
  for (const features of [['Guante sintético gris', 'Puño tejido de ensayo'], ['Guante sintético clase A', 'Talla sintética mediana'], ['Guante sintético tipo E', 'Talla sintética mediana']]) {
    const page = withFeatures(features);
    assert.deepEqual(run([page]).records[0].characteristics, features);
    assert.match(run([page], publish(features.join(' '))).stops.join('\n'), /La prueba de origen no encuentra/, features.join(' / '));
  }
  // El límite: una frase partida después de una palabra cualquiera son dos piezas, y la prueba no lo puede saber.
  assert.deepEqual(run([withFeatures(['El guante sintético no resiste', '300 grados sintéticos.'])], publish('300 grados sintéticos.')).stops, []);
});

test('con lowercaseJoins: false, una línea que empieza con minúscula es su propia pieza; las demás uniones siguen igual', () => {
  const off = { lowercaseJoins: false };
  const lower = withFeatures(['Guante sintético gris', 'puño tejido de ensayo', 'forro sintético']);
  assert.deepEqual(run([lower], undefined, off).records[0].characteristics, ['Guante sintético gris', 'puño tejido de ensayo', 'forro sintético']);
  // La prueba de origen lee igual: la línea sola pasa, las dos unidas se detienen.
  assert.deepEqual(run([lower], publish('puño tejido de ensayo'), off).stops, []);
  assert.match(run([lower], publish('Guante sintético gris puño tejido de ensayo'), off).stops.join('\n'), /La prueba de origen no encuentra/);
  // Después de una coma o de una preposición, la línea en minúscula sigue la anterior como siempre.
  for (const features of [['Guante sintético gris,', 'puño tejido de ensayo'], ['Guante sintético con', 'puño tejido de ensayo']]) {
    assert.deepEqual(run([withFeatures(features)], undefined, off).records[0].characteristics, [features.join(' ')], features[0]);
  }
  // Sin la clave, o con true, la regla de siempre.
  assert.deepEqual(run([lower], undefined, { lowercaseJoins: true }).records[0].characteristics, ['Guante sintético gris puño tejido de ensayo forro sintético']);
});

test('dos líneas en mayúsculas siguen una en la otra solo si llegan a una línea que termina una frase; una lista en mayúsculas queda en piezas', () => {
  const sentence = withFeatures(['ESTE GUANTE SINTÉTICO ES', 'APTO PARA', 'SOLDADURA DE ENSAYO.']);
  assert.deepEqual(run([sentence]).records[0].characteristics, ['ESTE GUANTE SINTÉTICO ES APTO PARA SOLDADURA DE ENSAYO.']);
  for (const text of ['APTO PARA SOLDADURA DE ENSAYO.', 'ESTE GUANTE SINTÉTICO ES']) assert.match(run([sentence], publish(text)).stops.join('\n'), /La prueba de origen no encuentra/, text);
  const list = withFeatures(['PUÑO SINTÉTICO TEJIDO', 'PALMA SINTÉTICA LISA', 'NORMA-SINTÉTICA 100']);
  assert.deepEqual(run([list]).records[0].characteristics, ['PUÑO SINTÉTICO TEJIDO', 'PALMA SINTÉTICA LISA', 'NORMA-SINTÉTICA 100']);
  assert.match(run([list], publish('PUÑO SINTÉTICO TEJIDO PALMA SINTÉTICA LISA')).stops.join('\n'), /La prueba de origen no encuentra/);
});

// Las abreviaturas de la lista cerrada, escritas a mano, con el punto.
const ABBREVIATED = ['p.', 'pág.', 'págs.', 'No.', 'Núm.', 'núm.', 'aprox.', 'Aprox.', 'approx.', 'pulg.', 'Ref.', 'ref.', 'Mod.', 'Ej.', 'ej.', 'Fig.', 'Tel.', 'Art.',
  'Vol.', 'vol.', 'Sr.', 'Sra.', 'Dr.', 'Ing.', 'Lic.', 'Cía.', 'vs.', 'máx.', 'max.', 'Max.', 'mín.', 'min.', 'Min.', 'MIN.', 'uds.', 'diam.', 'EE.UU.', 'St.'];

test('un punto después de una abreviatura de la lista no termina una frase; después de otra palabra, sí, si sigue una mayúscula, una cifra o un signo que abre', () => {
  for (const abbreviation of ABBREVIATED) {
    const page = withFeatures([`Medida sintética de 3 ${abbreviation} Para soldadura sintética de arco.`]);
    assert.match(run([page], publish('Para soldadura sintética de arco.')).stops.join('\n'), /«Para soldadura sintética de arco\.»/, abbreviation);
    assert.match(run([page], publish(`Medida sintética de 3 ${abbreviation}`)).stops.join('\n'), /La prueba de origen no encuentra/, abbreviation);
    // La descripción tampoco se corta ahí.
    const described = run([row({ summary: `Medida sintética de 3 ${abbreviation} Para soldadura sintética de arco.`, features: [] })]);
    assert.equal(described.records[0].description, `Medida sintética de 3 ${abbreviation} Para soldadura sintética de arco.`, abbreviation);
  }
  // Una palabra o una unidad que no está en la lista («luz.», «gas.», «etc.», «m.», «cm.», «kg.», «mts.», «cap.») termina la frase.
  for (const word of ['luz.', 'gas.', 'etc.', 'm.', 'cm.', 'kg.', 'mts.', 'cap.']) {
    for (const next of ['Resiste la chispa sintética.', '3 capas sintéticas.', '«Resiste» la chispa sintética.', '¿Resiste la chispa sintética?']) {
      const page = withFeatures([`Lámpara sintética de 10 ${word} ${next}`]);
      for (const text of [`Lámpara sintética de 10 ${word}`, next]) assert.deepEqual(run([page], publish(text)).stops, [], `${word} ${next} → ${text}`);
    }
    // Seguido de una minúscula, no.
    const lower = withFeatures([`Lámpara sintética de 10 ${word} de largo sintético.`]);
    assert.match(run([lower], publish(`Lámpara sintética de 10 ${word}`)).stops.join('\n'), /La prueba de origen no encuentra/, word);
  }
  // Unos puntos suspensivos nunca terminan una frase.
  for (const dots of ['...', '…']) {
    const page = withFeatures([`Apto para todo ensayo${dots} Excepto la chispa sintética.`]);
    assert.match(run([page], publish('Excepto la chispa sintética.')).stops.join('\n'), /«Excepto la chispa sintética\.»/, dots);
  }
});

test('una pregunta termina su frase al final de la pieza o antes de una mayúscula, nunca antes de su respuesta negativa en la línea siguiente', () => {
  const answered = withFeatures(['¿Apto para chispa sintética?', 'No.']);
  assert.match(run([answered], publish('¿Apto para chispa sintética?')).stops.join('\n'), /«¿Apto para chispa sintética\?»/);
  assert.deepEqual(run([answered], publish('¿Apto para chispa sintética? No.')).stops, []);
  assert.deepEqual(run([answered]).records[0].characteristics, ['¿Apto para chispa sintética? No.']);
  assert.equal(run([row({ summary: '¿Apto para chispa sintética?\nNo.', features: [] })]).records[0].description, '¿Apto para chispa sintética? No.');
  const lower = withFeatures(['¿Apto para chispa sintética? sí, en ensayo de taller.']);
  assert.match(run([lower], publish('sí, en ensayo de taller.')).stops.join('\n'), /La prueba de origen no encuentra/);
  const next = withFeatures(['¿Apto para chispa sintética? Revise la tabla de ensayo.']);
  assert.deepEqual(run([next], publish('Revise la tabla de ensayo.')).stops, []);
});

test('una línea vacía o solo una viñeta corta: ni la prueba ni lo que se escribe unen una línea con la que está del otro lado', () => {
  for (const gap of ['', '•', ' • ']) {
    const features = withFeatures(['Guante sintético que no', gap, 'es apto para soldadura sintética.']);
    assert.deepEqual(run([features]).records[0].characteristics, ['Guante sintético que no', 'es apto para soldadura sintética.'], JSON.stringify(gap));
    assert.match(run([features], publish('Guante sintético que no es apto para soldadura sintética.')).stops.join('\n'), /La prueba de origen no encuentra/, JSON.stringify(gap));
    const summary = row({ summary: `Primera frase sintética de la prueba.\n${gap}\nSegunda frase sintética de la prueba.`, features: [] });
    assert.equal(run([summary]).records[0].description, 'Primera frase sintética de la prueba.', JSON.stringify(gap));
    assert.match(run([summary], publish('Primera frase sintética de la prueba. Segunda frase sintética de la prueba.')).stops.join('\n'), /La prueba de origen no encuentra/, JSON.stringify(gap));
  }
});

test('una línea que la configuración dice rota (brokenTexts, por la huella de la línea) no da ninguna pieza, ni unida a la siguiente ni partida en frases', () => {
  const line = 'Chaleco sintético 2/ciere pegado de';
  const twoSentences = 'Chaleco sintético 2/ciere pegado. Segunda frase sintética.';
  const hash = text => createHash('sha256').update(text, 'utf8').digest('hex');
  const broken = (...texts) => ({ brokenTexts: texts.map(text => ({ sha256: hash(text), products: ['SIN-100'], reason: 'Una línea sintética rota.' })) });
  const joined = withFeatures([line, 'fibra sintética de ensayo.', 'Línea sintética sana.']);
  assert.deepEqual(run([joined], undefined, broken(line)).records[0].characteristics, ['Línea sintética sana.']);
  assert.match(run([joined], publish(`${line} fibra sintética de ensayo.`), broken(line)).stops.join('\n'), /La prueba de origen no encuentra/);
  const split = row({ summary: `Primera frase sintética de la prueba.\n${twoSentences}`, features: [twoSentences, 'Línea sintética sana.'] });
  const result = run([split], undefined, broken(twoSentences));
  assert.equal(result.records[0].description, 'Primera frase sintética de la prueba.');
  assert.deepEqual(result.records[0].characteristics, ['Línea sintética sana.']);
  // La línea rota al principio del resumen: no hay descripción, y se cuenta como rota.
  const first = run([row({ summary: `${twoSentences}\nOtra frase sintética de la prueba.`, features: [] })], undefined, broken(twoSentences));
  assert.equal(first.records[0].description, undefined);
  assert.deepEqual([...first.report.dropped.values()].filter(entry => entry.field === 'descripción').map(entry => `${entry.rule} · ${entry.count}`),
    ['texto roto en la página del fabricante (brokenTexts) · 1']);
  // La prueba sola, con una ficha armada a mano: ni la línea, ni sus frases, ni unida a otra.
  const record = characteristics => ({ ...base, characteristics });
  for (const text of ['Segunda frase sintética.', twoSentences, `Primera frase sintética de la prueba. ${twoSentences}`]) {
    assert.deepEqual(proveOrigin(record([text]), split, { ...settings, ...broken(twoSentences) }).map(failure => failure.text), [text], text);
    assert.deepEqual(proveOrigin(record([text]), split, settings), [], text);
  }
  for (const text of [`${line} fibra sintética de ensayo.`, 'fibra sintética de ensayo.']) {
    assert.deepEqual(proveOrigin(record([text]), joined, { ...settings, ...broken(line) }).map(failure => failure.text), [text], text);
  }
  // Una huella que no está en ninguna línea de la página: el informe lo dice.
  const unused = run([withFeatures(['Línea sintética sana.'])], undefined, broken('Texto sintético que la página no tiene.'));
  assert.deepEqual(unused.report.unusedBrokenTexts, [{ sha256: hash('Texto sintético que la página no tiene.'), products: ['SIN-100'], reason: 'Una línea sintética rota.' }]);
  assert.equal(run([joined], undefined, broken(line)).report.unusedBrokenTexts, undefined);
});

test('una huella de brokenTexts puede ser la de una sola frase: la descripción se detiene antes de ella, conserva las anteriores y el informe la encuentra en la página', () => {
  const hash = text => createHash('sha256').update(text, 'utf8').digest('hex');
  const summary = 'Eslinga sintética de ensayo. Longitud sintética: 1 m / 9 ft. Otra frase sintética.';
  const broken = sentence => ({ brokenTexts: [{ sha256: hash(sentence), products: ['SIN-100'], reason: 'Una medida sintética que no puede ser.' }] });
  const page = row({ summary, features: ['Longitud sintética: 1 m / 9 ft.', 'Línea sintética sana'] });
  const result = run([page], undefined, broken('Longitud sintética: 1 m / 9 ft.'));
  assert.deepEqual(result.stops, []);
  assert.equal(result.records[0].description, 'Eslinga sintética de ensayo.');
  // La misma frase, sola en una línea, tampoco es una característica.
  assert.deepEqual(result.records[0].characteristics, ['Línea sintética sana']);
  assert.equal(result.report.unusedBrokenTexts, undefined);
  // En un párrafo de la descripción que esta marca no lee, también se encuentra: la página no cambió.
  const second = row({ summary: 'Eslinga sintética de ensayo.', description: ['Primer párrafo sintético.', 'Segundo párrafo sintético. Frase sintética con la medida.'] });
  assert.equal(run([second], undefined, broken('Frase sintética con la medida.')).report.unusedBrokenTexts, undefined);
  // La primera frase: no hay descripción. La mitad de una frase no es una frase: no deja fuera nada, y el informe lo dice.
  assert.equal(run([page], undefined, broken('Eslinga sintética de ensayo.')).records[0].description, undefined);
  const half = run([page], undefined, broken('Longitud sintética: 1 m'));
  assert.equal(half.records[0].description, summary);
  assert.equal(half.report.unusedBrokenTexts.length, 1);
});

test('el sustantivo de un producto (nouns) que su página dice solo en una línea rota vale: la línea no se publica, pero dice qué es el producto', () => {
  const line = 'Peto sintético de ensayo.Color sintético.';
  const hash = createHash('sha256').update(line, 'utf8').digest('hex');
  const extra = { nouns: { 'SIN-100': 'Peto' }, brokenTexts: [{ sha256: hash, products: ['SIN-100'], reason: 'Una línea sintética rota.' }] };
  const page = row({ title: 'SIN-100', summary: line, features: ['Línea sintética sana'], specs: [], norms: [] });
  const result = run([page], undefined, extra);
  assert.deepEqual(result.stops, []);
  assert.equal(result.records[0].name, 'Peto SIN-100');
  assert.equal(result.records[0].description, undefined);
  assert.deepEqual(result.records[0].characteristics, ['Línea sintética sana']);
  // La línea rota sigue sin probar ningún texto de la ficha: solo el sustantivo.
  const record = { ...base, name: 'Peto SIN-100', description: line, characteristics: ['Peto sintético de ensayo.'] };
  assert.deepEqual(proveOrigin(record, page, { ...settings, ...extra }).map(failure => failure.field), ['la descripción', 'la característica 1']);
  // Un sustantivo que la página no dice en ninguna línea, rota o no, detiene la importación.
  const without = row({ title: 'SIN-100', summary: 'Frase sintética de ensayo.Color sintético.', features: ['Línea sintética sana'], specs: [], norms: [] });
  const brokenWithout = { ...extra, brokenTexts: [{ ...extra.brokenTexts[0], sha256: createHash('sha256').update('Frase sintética de ensayo.Color sintético.', 'utf8').digest('hex') }] };
  assert.match(run([without], undefined, brokenWithout).stops.join('\n'), /el nombre de golden-eagle-sin-100 .*«Peto SIN-100»/);
});

test('el lector puede dar el nombre (name): el principio del nombre, seguido del código; sin su punto final, y nada más', () => {
  const summary = 'Respirador sintético para ensayos.\nSynthetic respirator for tests.';
  const firstLine = page => page.summary.split('\n')[0];
  const named = run([row({ summary })], page => ({ ...page, name: firstLine(page).replace(/\.$/, '') }));
  assert.deepEqual(named.stops, []);
  assert.equal(named.records[0].name, 'Respirador sintético para ensayos SIN-100');
  // Con su punto, también.
  assert.equal(run([row({ summary })], page => ({ ...page, name: firstLine(page) })).records[0].name, 'Respirador sintético para ensayos. SIN-100');
  // Un nombre cortado a media frase o con una palabra de más detiene la importación.
  assert.match(run([row({ summary })], page => ({ ...page, name: 'Respirador sintético' })).stops.join('\n'), /el nombre de golden-eagle-sin-100/);
  assert.match(run([row({ summary })], page => ({ ...page, name: 'Respirador sintético para ensayos nuevo' })).stops.join('\n'), /el nombre de golden-eagle-sin-100/);
  // Un nombre con caracteres rotos se repara, y el informe anota la reparación del nombre, no la del título.
  const broken = run([row({ summary: 'Respirador sintÃ©tico para ensayos.\nSynthetic respirator.' })], page => ({ ...page, name: firstLine(page).replace(/\.$/, '') }));
  assert.equal(broken.records[0].name, 'Respirador sintético para ensayos SIN-100');
  assert.deepEqual(broken.report.repairs.filter(repair => repair.field === 'nombre').map(repair => [repair.before, repair.after]),
    [['Respirador sintÃ©tico para ensayos', 'Respirador sintético para ensayos']]);
  // Sin lector, una clave `name` de la fila bajada no es el nombre: el nombre sigue siendo el título.
  assert.equal(run([row({ summary, name: 'Otro nombre sintético' })]).records[0].name, 'Guante sintético para ensayos SIN-100');
});

test('con bulletItems, una línea sin viñeta sigue el elemento de la anterior; sin viñetas en la lista, la regla de siempre', () => {
  const features = ['• Banda sintética de 19 mm', '(3/4”) de ancho.', '• Hebilla sintética.', 'Segunda línea sintética del mismo elemento.', '• Funda sintética'];
  const joined = run([row({ features })], undefined, { bulletItems: true });
  assert.deepEqual(joined.stops, []);
  assert.deepEqual(joined.records[0].characteristics, ['Banda sintética de 19 mm (3/4”) de ancho.', 'Hebilla sintética. Segunda línea sintética del mismo elemento.', 'Funda sintética']);
  // Sin la clave, cada línea que no sigue una frase partida es un elemento.
  assert.deepEqual(run([row({ features })]).records[0].characteristics, ['Banda sintética de 19 mm', '(3/4”) de ancho.', 'Hebilla sintética.', 'Segunda línea sintética del mismo elemento.', 'Funda sintética']);
  // Una lista sin viñetas sigue la regla de siempre: una línea con minúscula sigue la anterior.
  assert.deepEqual(run([row({ features: ['Banda sintética de 19 mm', 'y de ancho fijo.', 'Hebilla sintética.'] })], undefined, { bulletItems: true }).records[0].characteristics,
    ['Banda sintética de 19 mm y de ancho fijo.', 'Hebilla sintética.']);
  // Un lector que une dos elementos con viñeta detiene la importación.
  const glued = run([row({ features })], page => ({ ...page, features: ['• Hebilla sintética. • Funda sintética'] }), { bulletItems: true });
  assert.match(glued.stops.join('\n'), /la característica 1 de golden-eagle-sin-100/);
});

test('con descriptionLines, las líneas de la descripción son un texto partido en secciones por sus encabezados', () => {
  const description = ['Función:', 'Respirador sintético para ensayos. Uso', 'en trabajos sintéticos.', 'Apto para altura sintética.', 'Características:', 'Línea sintética uno.'];
  // El lector deja como párrafo las líneas de la sección «Función:» (ya probado como un solo texto).
  const section = page => ({ ...page, summary: '', description: [page.description.slice(1, 4).join('\n')] });
  const settingsOf = extra => ({ descriptionFrom: 'description', ...extra });
  const lines = run([row({ summary: '', description })], section, settingsOf({ descriptionLines: true }));
  assert.deepEqual(lines.stops, []);
  assert.equal(lines.records[0].description, 'Respirador sintético para ensayos. Uso en trabajos sintéticos. Apto para altura sintética.');
  // Sin la clave, cada elemento de la descripción es un párrafo: el texto que cruza tres no está en la página.
  assert.match(run([row({ summary: '', description })], section, settingsOf({})).stops.join('\n'), /la descripción de golden-eagle-sin-100/);
  // Un texto que salta un encabezado no está en la página.
  const skipping = page => ({ ...page, summary: '', description: ['Apto para altura sintética.\nLínea sintética uno.'] });
  assert.match(run([row({ summary: '', description })], skipping, settingsOf({ descriptionLines: true })).stops.join('\n'), /la descripción de golden-eagle-sin-100/);
  // Una línea que termina en «:» y niega no es un encabezado: lo que la sigue no es una pieza sola.
  const negated = ['Función:', 'No apto para:', 'Soldadura sintética para ensayos.'];
  const after = page => ({ ...page, summary: '', description: ['Soldadura sintética para ensayos.'] });
  assert.match(run([row({ summary: '', description: negated })], after, settingsOf({ descriptionLines: true })).stops.join('\n'), /la descripción de golden-eagle-sin-100/);
});

test('con titleSeparator, cada pieza del título partido en el separador del fabricante es una pieza; y lo que sigue al código al principio del título, también sin el espacio del separador', () => {
  const title = 'SIN-100 - Guante sintético para ensayos - Puño sintético tejido - Palma sintética de nitrilo';
  // El lector toma el nombre y las características de las piezas del título; las separa con una línea vacía.
  const pieces = page => {
    const [, name = '', ...rest] = page.title.split(' - ');
    return { ...page, name, features: rest.flatMap(text => ['', text]) };
  };
  const split = run([row({ title, features: [] })], pieces, { titleSeparator: ' - ' });
  assert.deepEqual(split.stops, []);
  assert.equal(split.records[0].name, 'Guante sintético para ensayos SIN-100');
  assert.deepEqual(split.records[0].characteristics, ['Puño sintético tejido', 'Palma sintética de nitrilo']);
  // Sin la clave, una pieza del título no es una pieza de la página.
  assert.match(run([row({ title, features: [] })], pieces).stops.join('\n'), /el nombre de golden-eagle-sin-100/);
  // Dos piezas pegadas, o una pieza cortada, no están en la página.
  const glued = page => ({ ...page, name: 'Guante sintético para ensayos - Puño sintético tejido' });
  assert.match(run([row({ title, features: [] })], glued, { titleSeparator: ' - ' }).stops.join('\n'), /el nombre de golden-eagle-sin-100/);
  const cut = page => ({ ...page, name: 'Guante sintético' });
  assert.match(run([row({ title, features: [] })], cut, { titleSeparator: ' - ' }).stops.join('\n'), /el nombre de golden-eagle-sin-100/);
  // Lo que sigue al código al principio del título: con el separador sin uno de sus espacios, o con solo un espacio.
  const afterCode = page => ({ ...page, name: 'Guante sintético para ensayos' });
  for (const written of ['SIN-100 -Guante sintético para ensayos', 'SIN-100 Guante sintético para ensayos', 'SIN-100- Guante sintético para ensayos - Puño sintético tejido']) {
    assert.deepEqual(run([row({ title: written, features: [] })], afterCode, { titleSeparator: ' - ' }).stops, [], written);
  }
  // Solo después del código del producto, y solo si lo sigue un espacio o el separador con uno de sus espacios: no
  // después de otro texto, ni del separador pegado a las dos palabras.
  for (const written of ['OTRO-1 Guante sintético para ensayos', 'OTRO-10 Guante sintético para ensayos', 'SIN-100X Guante sintético para ensayos', 'SIN-100-Guante sintético para ensayos', 'Serie SIN-100 Guante sintético para ensayos']) {
    assert.match(run([row({ title: written, features: [] })], afterCode, { titleSeparator: ' - ' }).stops.join('\n'), /el nombre de golden-eagle-sin-100/, written);
  }
  // Una pieza del título que la configuración dice rota no prueba nada.
  const sha256 = createHash('sha256').update('Guante sintético para ensayos', 'utf8').digest('hex');
  const brokenTexts = [{ sha256, products: ['SIN-100'], reason: 'Una pieza sintética del título que se dice rota.' }];
  assert.match(run([row({ title, features: [] })], pieces, { titleSeparator: ' - ', brokenTexts }).stops.join('\n'), /el nombre de golden-eagle-sin-100/);
});

// Las piezas que la prueba acepta, una por una, sobre filas y fichas armadas a mano: lo que esperan está escrito aquí.
const hand = (rowExtra, recordExtra, extraSettings = {}) => proveOrigin({ ...base, ...recordExtra }, row(rowExtra), { ...settings, ...extraSettings })
  .map(failure => `${failure.field}: ${failure.text}`);

test('con bulletItems, solo las características se agrupan por sus viñetas: las líneas del resumen siguen la regla de siempre', () => {
  const page = { summary: 'Guante sintético de ensayo\nPuño sintético largo', features: ['• Uno sintético', 'sigue el uno sintético'] };
  // La segunda línea del resumen es su propia pieza, aunque la segunda línea de las características siga a la primera.
  assert.deepEqual(hand(page, { characteristics: ['Puño sintético largo'] }, { bulletItems: true }), []);
  assert.deepEqual(hand(page, { characteristics: ['Uno sintético sigue el uno sintético'] }, { bulletItems: true }), []);
  assert.deepEqual(hand(page, { characteristics: ['sigue el uno sintético'] }, { bulletItems: true }), ['la característica 1: sigue el uno sintético']);
});

test('un nombre es una pieza de la página también con su punto final, nunca con «:»', () => {
  const name = 'Guante sintético de ensayo SIN-100';
  assert.deepEqual(hand({ title: 'Otro título sintético', features: ['Guante sintético de ensayo.'] }, { name }), []);
  assert.deepEqual(hand({ title: 'Otro título sintético', features: ['Guante sintético de ensayo'] }, { name }), []);
  assert.deepEqual(hand({ title: 'Otro título sintético', features: ['Guante sintético de ensayo:'] }, { name }), [`el nombre: ${name}`]);
});

test('el nombre que da el lector: con caracteres rotos que no se reparan, o vacío, no da paso al título', async () => {
  const { nameOf } = await import('../scripts/importar/identidad.mjs');
  const { registryLeaks } = await import('../scripts/scan-dist.mjs');
  const leaks = registryLeaks(registry, brands);
  const title = 'Guante sintético de ensayo';
  assert.deepEqual(nameOf({ name: 'Guante sint\uFFFDtico', title }, {}, 'SIN-1', undefined, URL, leaks),
    { problem: 'el nombre que da el lector lleva caracteres rotos que no se pueden reparar' });
  assert.deepEqual(nameOf({ name: '', title }, {}, 'SIN-1', undefined, URL, leaks), { problem: 'el fabricante no publica un nombre' });
  // Sin la clave, el título.
  assert.equal(nameOf({ title }, {}, 'SIN-1', undefined, URL, leaks).name, 'Guante sintético de ensayo SIN-1');
});

test('un encabezado de la descripción termina en «:» y no niega, sea corto o largo', async () => {
  const { isHeading } = await import('../scripts/importar/texto.mjs');
  assert.equal(isHeading('Función:'), true);
  assert.equal(isHeading('Características sintéticas del guante de ensayo para el banco:'), true);
  assert.equal(isHeading('No apto para:'), false);
  assert.equal(isHeading('Función: sintética'), false);
});

test('las piezas del título: el título partido en el separador, y lo que sigue al código solo cuando el título empieza con él', async () => {
  const { titlePieces } = await import('../scripts/importar/origen.mjs');
  const separator = { titleSeparator: ' - ' };
  assert.deepEqual(titlePieces({ title: 'SIN-1 - Nombre sintético - Rasgo sintético' }, separator, 'SIN-1'), ['SIN-1', 'Nombre sintético', 'Rasgo sintético']);
  assert.deepEqual(titlePieces({ title: 'Nombre sintético - Rasgo sintético' }, separator, undefined), ['Nombre sintético', 'Rasgo sintético']);
  // El código en medio del título no parte nada.
  assert.deepEqual(titlePieces({ title: 'Funda SIN-1 de ensayo' }, separator, 'SIN-1'), ['Funda SIN-1 de ensayo']);
  assert.deepEqual(titlePieces({ title: 'SIN-1 Funda de ensayo' }, separator, 'SIN-1'), ['SIN-1 Funda de ensayo', 'Funda de ensayo']);
  assert.deepEqual(titlePieces({ title: 'SIN-1 Funda de ensayo' }, {}, 'SIN-1'), []);
});

test('las páginas hermanas son las que llevan la última categoría del fabricante de la página, no la primera', () => {
  const page = (n, categories, summary) => row({ url: `${SITE}/producto-sintetico/?p=${n}`, codes: [{ label: 'Código', value: `SIN-${n}00` }], title: `Producto sintético ${n}`, categories, summary });
  const own = page(1, ['Familia sintética', 'Subfamilia uno'], 'Frase sintética de ensayo. Otra frase sintética.');
  const sameFirst = page(2, ['Familia sintética', 'Subfamilia dos'], 'Faja sintética de la familia. Otra frase sintética.');
  const sameLast = page(3, ['Otra familia sintética', 'Subfamilia uno'], 'Peto sintético de la subfamilia. Otra frase sintética.');
  const siblings = siblingTexts([own, sameFirst, sameLast])(own);
  assert.equal(siblings.length, 1);
  assert.match(siblings[0], /peto sintético de la subfamilia/);
  assert.doesNotMatch(siblings[0], /faja/);
  // En la importación: el sustantivo de la página que comparte la última categoría pasa; el de la que solo comparte la primera, no.
  const categories = { 'Familia sintética': { categoryIds: ['manos'] }, 'Otra familia sintética': { categoryIds: ['manos'] }, 'Subfamilia uno': null, 'Subfamilia dos': null };
  const withNoun = noun => run([own, sameFirst, sameLast], undefined, { categories, nounsBeforeName: { 'SIN-100': noun } });
  assert.deepEqual(withNoun('Peto').stops, []);
  assert.equal(withNoun('Peto').records.find(record => record.model === 'SIN-100').name, 'Peto Producto sintético 1 SIN-100');
  assert.match(withNoun('Faja').stops.join('\n'), /el nombre de golden-eagle-sin-100 .*«Faja Producto sintético 1 SIN-100»/);
});

test('con un sustantivo antes del nombre publicado (nounsBeforeName), lo que sigue al sustantivo se prueba como un nombre publicado: no lo excusa el sustantivo de una categoría ni el del producto', () => {
  const page = row({ title: 'Línea Sintética Pro', summary: 'Peto sintético de ensayo con un guante de la línea. Otra frase sintética.' });
  const record = name => ({ id: 'golden-eagle-sin-100', model: 'SIN-100', name, source: { url: URL } });
  const nameFailures = (name, extra) => proveOrigin(record(name), page, { ...settings, ...extra }).filter(failure => failure.field === 'el nombre');
  // Sin sustantivo antes, el sustantivo de la categoría seguido del código se excusa («Guante SIN-100»).
  assert.deepEqual(nameFailures('Guante SIN-100', {}), []);
  // Con el sustantivo antes, lo que sigue es el nombre publicado y tiene que estar en la página: «Guante» no es una pieza.
  assert.deepEqual(nameFailures('Peto Guante SIN-100', { nounsBeforeName: { 'SIN-100': 'Peto' } }), [{ field: 'el nombre', text: 'Peto Guante SIN-100' }]);
  // Tampoco lo excusa el sustantivo del producto (nouns), aunque su página lo lleve como palabra («guante»).
  assert.deepEqual(nameFailures('Peto Guante SIN-100', { nounsBeforeName: { 'SIN-100': 'Peto' }, nouns: { 'SIN-100': 'Guante' } }), [{ field: 'el nombre', text: 'Peto Guante SIN-100' }]);
  // Lo que sí está en la página después del sustantivo pasa.
  assert.deepEqual(nameFailures('Peto Línea Sintética Pro SIN-100', { nounsBeforeName: { 'SIN-100': 'Peto' } }), []);
});
