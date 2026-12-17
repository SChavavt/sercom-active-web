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

test('un texto que cruza dos párrafos o dos líneas empieza donde empieza uno y termina donde termina otro o una frase', () => {
  const paragraphs = row({
    summary: '', description: ['Párrafo sintético uno que no se usa con solventes.', 'Apto para tareas generales del taller sintético.'],
    features: ['Línea sintética uno no apta', 'para cortes fuertes en ensayo'],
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
  // Dos párrafos enteros que terminan su frase: son dos piezas, no una frase partida.
  const twoParagraphs = run([paragraphs], item => ({ ...item, features: [`${item.description[0]} ${item.description[1]}`] }));
  assert.match(twoParagraphs.stops.join('\n'), /«Párrafo sintético uno que no se usa con solventes\. Apto para tareas generales del taller sintético\.»/);
  // Líneas seguidas y enteras, unidas por un lector (la página partió una frase): pasa.
  const whole = run([paragraphs], item => ({ ...item, features: [`${item.features[0]} ${item.features[1]}`] }));
  assert.deepEqual(whole.stops, []);
  // Las frases del principio de párrafos seguidos, hasta el final de una frase: pasa (así se arma una descripción).
  const opening = run([row({ summary: '', description: ['Guante sintético de fibra', 'gris de prueba. Segunda frase sintética del párrafo.'] })],
    item => ({ ...item, description: [`${item.description[0]} ${item.description[1]}`] }));
  assert.deepEqual(opening.stops, []);
  assert.equal(opening.records[0].description, 'Guante sintético de fibra gris de prueba. Segunda frase sintética del párrafo.');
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
  const wrapped = run([row({ summary: 'Guante sintético de fibra gris\nde prueba para ensayos. Otra frase sintética.', features: [] })]);
  assert.deepEqual(wrapped.stops, []);
  assert.equal(wrapped.records[0].description, 'Guante sintético de fibra gris de prueba para ensayos. Otra frase sintética.');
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
    summary: 'Guante sintético que no es\napto para soldadura sintética de arco.\nTercera línea sintética.',
    description: ['Guante sintético de ensayo NO', 'apto para chispa sintética', 'Use con careta sintética', 'modelo No. 5 para ensayo de carga.'],
    features: ['Soporta una carga sintética de', '3.5 toneladas de ensayo'], norms: [], specs: [],
  });
  const plain = run([page]);
  assert.deepEqual(plain.stops, []);
  // Sin lector, la línea que sigue va unida a la suya también como característica.
  assert.deepEqual(plain.records[0].characteristics, ['Soporta una carga sintética de 3.5 toneladas de ensayo']);
  const stops = text => run([page], item => ({ ...item, features: [text] })).stops.join('\n');
  for (const text of ['apto para soldadura sintética de arco.', 'Guante sintético que no es', 'apto para chispa sintética', 'Guante sintético de ensayo NO',
    '3.5 toneladas de ensayo', 'Soporta una carga sintética de', 'apto para soldadura sintética de arco. Tercera línea sintética.',
    'Use con careta sintética modelo No.', 'Guante sintético de ensayo NO apto para chispa sintética Use con careta sintética']) {
    assert.match(stops(text), /La prueba de origen no encuentra en la página bajada la característica 1/, text);
  }
  // Pasan: la frase entera, unida a la línea donde empieza, y las líneas enteras que siguen.
  for (const text of ['Guante sintético que no es apto para soldadura sintética de arco.', 'Guante sintético de ensayo NO apto para chispa sintética',
    'Guante sintético que no es apto para soldadura sintética de arco. Tercera línea sintética.', 'Use con careta sintética modelo No. 5 para ensayo de carga.']) {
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
