import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { countBlocks, renderReport, renderSummary, sharedGroups } from '../scripts/importar/informe.mjs';
import { characteristicsOf, dropText, standardsOf, textContext } from '../scripts/importar/contenido.mjs';
import { documentsOf } from '../scripts/importar/variantes.mjs';
import { registryLeaks } from '../scripts/scan-dist.mjs';
import { readJson } from './helpers.mjs';
import { emptyReport, transformRows } from '../scripts/importar/transformar.mjs';

// El informe de una marca y el resumen de la orden (scripts/importar/informe.mjs), con un informe sintético.
const URL = 'https://www.goldeneagle.com.mx/producto-sintetico/?p=';

function sample() {
  const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
  Object.assign(report, { pagesRead: 6, written: 3 });
  report.held.push({ title: 'Guante sintético B', url: `${URL}2`, reason: 'el fabricante no publica un código para este producto' });
  report.held.push({ title: 'Guante sintético A', url: `${URL}1`, reason: 'sin categoría del sitio (la página no tiene categorías)' });
  report.omitted.push({ title: 'Guante sintético C', url: `${URL}3`, reason: 'ya está escrito a mano (golden-eagle-sin-3): el mismo código' });
  report.out.push({ title: 'Detector sintético', url: `${URL}4`, categories: ['Detectores'] });
  report.notices.push({ check: 'misma-foto', title: 'La misma foto principal en dos productos o más', count: 2, total: 6, examples: ['Guante sintético A · Guante sintético B'], acknowledged: 'Revisado: es la foto de la familia.' });
  dropText(report, 'característica', 'más de 160 caracteres', 'Línea sintética larga');
  report.repairs.push({ field: 'nombre', title: 'Guante sintético japonés', url: `${URL}5`, before: 'Guante sintÃ©tico japonÃ©s', after: 'Guante sintético japonés' });
  report.categories.set('Guantes sintéticos', { action: 'manos', count: 4 });
  report.unlistedCategories.set('Nueva sintética', 1);
  report.blocks = countBlocks([{ description: 'x', image: {} }, { characteristics: ['y'] }, {}]);
  return report;
}

test('el informe lleva sus partes en el orden que se lee', () => {
  const text = renderReport(sample(), [{ fetchedAt: '2026-11-20T10:00:00Z' }, { fetchedAt: '2026-11-21T10:00:00Z' }]);
  const headings = text.split('\n').filter(line => line.startsWith('#'));
  assert.deepEqual(headings, [
    '# Importación de Golden Eagle (golden-eagle)',
    '## Cuentas',
    '## Avisos de la revisión de lo bajado',
    '## Retenidas (cada una necesita una decisión)',
    '## Omitidas',
    '## Fuera de las diez categorías del sitio',
    '## Lo que se dejó fuera, por campo y regla',
    '## Productos que pierden un texto con «100 %», por código',
    '## Textos rotos de la configuración que ya no están en lo bajado',
    '## Textos en inglés de la configuración que no dejaron fuera nada',
    '## Fotos de la configuración que no encuentran ningún producto',
    '## Productos distintos con la misma foto o el mismo documento',
    '## Caracteres rotos reparados',
    '## Categorías del fabricante y lo que hace la tabla de la marca',
    '## Categorías del fabricante que la tabla no tiene',
  ]);
  assert.match(text, /Páginas bajadas entre el 2026-11-20 y el 2026-11-21\./);
  assert.match(text, /- Fichas con cada bloque: descripción 1 · características 1 · especificaciones 0 · normas 0 · variantes 0 · documentos 0 · foto 1 · unidad de venta 0\n- Sin ningún texto del fabricante \(ni descripción, ni características, ni especificaciones, ni normas\): 1\n/);
  // Las retenidas, por título.
  assert.match(text, /- Guante sintético A — sin categoría del sitio .*\n- Guante sintético B — el fabricante no publica/);
  assert.match(text, /  - Reconocido en la configuración de la marca: Revisado: es la foto de la familia\./);
  assert.match(text, /- Detectores: 1\n  - Detector sintético \(/);
  assert.match(text, /- característica · más de 160 caracteres: 1\n  - Línea sintética larga\n/);
  assert.match(text, /«Guante sintÃ©tico japonÃ©s» → «Guante sintético japonés»/);
  assert.match(text, /- Guantes sintéticos → manos: 4\n/);
  assert.match(text, /- Nueva sintética: 1\n$/);
  // El mismo informe da el mismo texto.
  assert.equal(renderReport(sample(), []), renderReport(sample(), []));
});

test('las conservadas de antes empiezan diciendo qué foto conserva cada una: la de relleno se quita solo de la que volvió sin datos', () => {
  const report = sample();
  report.kept.push({ id: 'golden-eagle-sin-6', name: 'Guante sintético F SIN-6', url: `${URL}6`, reason: 'ya no aparece en lo bajado' });
  const text = renderReport(report, []);
  assert.ok(text.includes('## Conservadas de antes\n\n'
    + 'Una descarga que no trae un producto, lo trae sin datos (también con otro código en su misma página) o lo trae en una versión que el validador del catálogo rechaza nunca borra su ficha: '
    + 'queda la de antes, como estaba y con su foto, salvo que la configuración la retire o le quite la foto (withoutPhoto). '
    + 'Solo la que se conserva porque su página volvió sin datos queda además sin foto cuando la que su página publica esta vez es de relleno (placeholderPhotos); '
    + 'la que se conserva por otro motivo guarda su foto hasta que su página vuelva con datos o withoutPhoto se la quite.\n\n'
    + `- Guante sintético F SIN-6 (golden-eagle-sin-6, ${URL}6) — ya no aparece en lo bajado\n`), text);
});

test('el resumen dice lo escrito, lo que necesita una decisión y cómo revisar', () => {
  const report = sample();
  assert.deepEqual(renderSummary(report, { simulate: false, photos: 1 }), [
    'Golden Eagle (golden-eagle): 6 páginas leídas.',
    'Fichas escritas: 3 (con foto: 1; conservadas de antes: 0; reemplazadas: 0; retiradas: 0).',
    'Omitidas: 1 · fuera de las diez categorías del sitio: 1 · retenidas: 2 · avisos de la revisión: 1.',
    'Cada retenida necesita una decisión: el informe dice cuál y por qué.',
    'Escrito: src/data/importado/golden-eagle.json, su manifiesto src/data/importado/golden-eagle.manifiesto.json, su informe src/data/importado/golden-eagle.informe.md y las fotos en src/assets/productos/.',
    'Para revisar el resultado: npm run check',
  ]);
  // La simulación no escribe el informe ni nada que revisar: no dice «el informe dice cuál» ni «npm run check».
  assert.deepEqual(renderSummary(report, { simulate: true, photos: 1 }), [
    'Golden Eagle (golden-eagle): 6 páginas leídas.',
    'Fichas escritas: 3 (con foto: 1; conservadas de antes: 0; reemplazadas: 0; retiradas: 0).',
    'Omitidas: 1 · fuera de las diez categorías del sitio: 1 · retenidas: 2 · avisos de la revisión: 1.',
    'Cada retenida necesita una decisión: la corrida sin --simular escribe el informe, que dice cuál y por qué.',
    'Simulación: no se escribió nada. Para escribirlo, corre la orden sin --simular.',
  ]);
  report.held.length = 0;
  assert.deepEqual(renderSummary(report, { simulate: true, photos: 1 }).at(-1), 'Simulación: no se escribió nada. Para escribirlo, corre la orden sin --simular.');
  assert.equal(renderSummary(report, { simulate: true, photos: 1 }).length, 4);
});

test('las páginas fuera por decisión de quien dirige el proyecto se cuentan aparte, en el resumen y en el informe, por motivo; sin ninguna, nada cambia', () => {
  const report = sample();
  const reason = 'fuera por decisión sintética de prueba (1 de enero de 2026)';
  report.outByDecision.push({ title: 'Guante sintético Z', url: `${URL}8`, reason }, { title: 'Guante sintético Y', url: `${URL}7`, reason });
  assert.equal(renderSummary(report, { simulate: false, photos: 1 })[2],
    'Omitidas: 1 · fuera de las diez categorías del sitio: 1 · fuera por decisión de quien dirige el proyecto: 2 · retenidas: 2 · avisos de la revisión: 1.');
  const text = renderReport(report, []);
  assert.ok(text.includes('- Fuera de las diez categorías del sitio: 1\n- Fuera por decisión de quien dirige el proyecto: 2\n- Retenidas: 2\n'), text);
  assert.ok(text.includes('## Fuera de las diez categorías del sitio\n\n- Detectores: 1\n'
    + `  - Detector sintético (${URL}4)\n\n`
    + '## Fuera por decisión de quien dirige el proyecto\n\n'
    + '- fuera por decisión sintética de prueba (1 de enero de 2026): 2\n'
    + `  - Guante sintético Y (${URL}7)\n  - Guante sintético Z (${URL}8)\n\n## Lo que se dejó fuera`), text);
  // Sin ninguna, el resumen y el informe no las nombran.
  assert.doesNotMatch(renderReport(sample(), []), /decisión de quien dirige/);
  assert.equal(renderSummary(sample(), { simulate: false, photos: 1 })[2], 'Omitidas: 1 · fuera de las diez categorías del sitio: 1 · retenidas: 2 · avisos de la revisión: 1.');
});

test('lo que se dejó fuera dice, por campo, cuántas líneas se leyeron, cuántas se escribieron y cuántas quedaron fuera', () => {
  const report = sample();
  report.tally.set('característica', { read: 4, written: 3 });
  const text = renderReport(report, []);
  assert.match(text, /## Lo que se dejó fuera, por campo y regla\n\n- característica: 4 leídas = 3 escritas \+ 1 dejada fuera\n- característica · más de 160 caracteres: 1\n  - Línea sintética larga\n/);
  // Si no suman, el informe no lo esconde.
  report.tally.set('característica', { read: 5, written: 3 });
  assert.match(renderReport(report, []), /- característica: 5 leídas, 3 escritas y 1 dejada fuera: no suman; es un defecto del importador\n/);
});

test('el informe lista los productos distintos que comparten la foto o un documento', () => {
  const report = sample();
  report.shared = {
    photos: [['golden-eagle-sin-1', 'golden-eagle-sin-2']],
    documents: [{ url: 'https://www.goldeneagle.com.mx/fichas/sintetica.pdf', ids: ['golden-eagle-sin-1', 'golden-eagle-sin-3'] }],
  };
  const text = renderReport(report, []);
  assert.match(text, /## Productos distintos con la misma foto o el mismo documento\n\nComo los publica el fabricante; revisa que sean productos distintos\.\n\n- La misma foto: golden-eagle-sin-1, golden-eagle-sin-2\n- El mismo documento \(https:\/\/www\.goldeneagle\.com\.mx\/fichas\/sintetica\.pdf\): golden-eagle-sin-1, golden-eagle-sin-3\n/);
  assert.match(renderReport(sample(), []), /## Productos distintos con la misma foto o el mismo documento\n\nNinguno\.\n/);
});

test('los grupos de productos con la misma foto o el mismo documento no cuentan la página de cada producto', () => {
  const page = id => `https://fabricante-sintetico.example/producto/${id}/`;
  const records = [
    { id: 'b', source: { url: page('b') }, documents: [{ url: 'https://fabricante-sintetico.example/ficha.pdf' }, { url: page('b') }] },
    { id: 'a', source: { url: page('a') }, documents: [{ url: 'https://fabricante-sintetico.example/ficha.pdf' }, { url: page('a') }] },
    { id: 'c', source: { url: page('c') }, documents: [{ url: page('c') }] },
    // La página de c, publicada como documento de d, no los junta: para c es su propia página y no cuenta.
    { id: 'd', source: { url: page('d') }, documents: [{ url: page('c') }, { url: page('d') }] },
  ];
  const hashes = new Map([['a', 'h1'], ['b', 'h2'], ['c', 'h1'], ['d', 'h3']]);
  assert.deepEqual(sharedGroups(records, hashes), {
    photos: [['a', 'c']],
    documents: [{ url: 'https://fabricante-sintetico.example/ficha.pdf', ids: ['a', 'b'] }],
  });
});

test('las cuentas de un campo dicen lo que incluyen las leídas que no vienen de ese campo, y las líneas bajadas que no se leen', async () => {
  const leaks = registryLeaks(await readJson('research/Sercom_Active_Fuentes_Catalogos.json'), await readJson('src/data/brands.json'));
  const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
  const page = n => `${URL}${n}`;
  const context = n => textContext({ report, leaks, title: `Producto sintético ${n}`, url: page(n) });
  const settings = { documentLabels: { one: 'Ficha técnica sintética (PDF)', several: 'Ficha técnica sintética: {nombre} (PDF)' }, features: false };
  // Dos productos: uno con un documento bajado y otro sin ninguno; cada uno lleva además su página.
  documentsOf({ documents: [{ label: 'Ficha', url: 'https://www.goldeneagle.com.mx/ficha-sintetica-1.pdf' }] }, settings, page(1), context(1));
  documentsOf({ documents: [] }, settings, page(2), context(2));
  // Normas: dos de la página y una de una fila de normas de la tabla.
  standardsOf({ norms: ['NORMA-SIN 1', 'NORMA-SIN 2'] }, ['NORMA-SIN 3'], page(1), context(1));
  // Características que la configuración no lee: tres líneas con texto y una vacía.
  characteristicsOf({ features: ['Línea sintética uno', 'Línea sintética dos', '', 'Línea sintética tres'] }, settings, undefined, context(1));
  characteristicsOf({ features: ['Línea sintética cuatro'] }, settings, undefined, context(2));
  const text = renderReport(report, []);
  const section = text.slice(text.indexOf('## Lo que se dejó fuera'), text.indexOf('## Productos que pierden'));
  assert.deepEqual(section.trim().split('\n').slice(2), [
    '- característica: 4 bajadas que no se leen (la configuración dice features: false)',
    '- documento: 3 leídas = 3 escritas + 0 dejadas fuera; de las leídas, 2 son la página del producto, que agrega el importador',
    '- norma: 3 leídas = 3 escritas + 0 dejadas fuera; de las leídas, 1 es una designación de una fila de normas de la tabla (normSpecs)',
  ]);
});

// Una importación sintética de dos productos, con la configuración que se pase.
async function imported(rows, extra = {}) {
  const settings = { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } }, ...extra };
  const { report } = transformRows({
    brand: { id: 'golden-eagle', name: 'Golden Eagle' }, module: { settings }, rows,
    registry: await readJson('research/Sercom_Active_Fuentes_Catalogos.json'), brands: await readJson('src/data/brands.json'),
    handWritten: { schemaVersion: 1, categories: (await readJson('src/data/catalog.json')).categories, products: [] },
  });
  return renderReport(report, []);
}
const page = (n, extra) => ({ url: `${URL}${n}`, fetchedAt: '2026-11-20T10:00:00Z', status: 200, lang: 'es-MX', title: `Guante sintético de ensayo ${n}`,
  codes: [{ label: 'Código', value: `SIN-${n}` }], categories: ['Guantes sintéticos'], summary: '', description: [], features: [], specs: [], variants: [], norms: [], documents: [], images: [], ...extra });
/** Las líneas de una lista de una sección del informe. */
const sectionLines = (text, heading) => text.slice(text.indexOf(heading)).split('\n\n').slice(1, 3).join('\n\n').split('\n').filter(line => line.startsWith('- '));

test('el informe dice cada huella de brokenTexts que ya no está en ninguna línea de lo bajado de sus productos', async () => {
  const text = await imported([page(1, { features: ['Línea sintética sana.'] })], { brokenTexts: [{ sha256: 'a'.repeat(64), products: ['SIN-1'], reason: 'Una línea sintética rota.' }] });
  assert.deepEqual(sectionLines(text, '## Textos rotos de la configuración que ya no están en lo bajado'), [
    `- brokenTexts ${'a'.repeat(64)} (SIN-1): ya no está en la página: revisar el ajuste`,
  ]);
  assert.match(await imported([page(1, { features: ['Línea sintética sana.'] })]), /## Textos rotos de la configuración que ya no están en lo bajado\n\nNinguno\./);
});

test('el informe dice cada entrada de englishTexts que esta vez no dejó fuera ningún texto, y no la que sí', async () => {
  const hash = text => createHash('sha256').update(text, 'utf8').digest('hex');
  const englishTexts = [
    { sha256: hash('Synthetic line for the bench'), reason: 'Una característica sintética en inglés.' },
    { sha256: 'e'.repeat(64), products: ['SIN-1'], reason: 'Un valor sintético que ya no está.' },
  ];
  const text = await imported([page(1, { features: ['Synthetic line for the bench', 'Línea sintética sana.'] })], { englishTexts });
  assert.deepEqual(sectionLines(text, '## Textos en inglés de la configuración que no dejaron fuera nada'), [
    `- englishTexts ${'e'.repeat(64)} (SIN-1): no dejó fuera ningún texto: revisar el ajuste`,
  ]);
  assert.match(text, /- característica · en inglés \(englishTexts\): 1/);
  const all = await imported([page(1, { features: ['Línea sintética sana.'] })], { englishTexts: englishTexts.slice(0, 1) });
  assert.deepEqual(sectionLines(all, '## Textos en inglés de la configuración que no dejaron fuera nada'), [
    `- englishTexts ${hash('Synthetic line for the bench')} (todos los productos): no dejó fuera ningún texto: revisar el ajuste`,
  ]);
  assert.match(await imported([page(1, { features: ['Línea sintética sana.'] })]), /## Textos en inglés de la configuración que no dejaron fuera nada\n\nNinguno\./);
});

test('el informe lista por código los productos que pierden un texto con «100 %», también el retenido por su nombre', async () => {
  const text = await imported([page(1, { features: ['Guante sintético 100% hipoalergénico.', 'Línea sintética sana.'] }), page(2, { title: 'Guante sintético 100% hipoalergénico' })]);
  assert.deepEqual(sectionLines(text, '## Productos que pierden un texto con «100 %», por código'), [
    `- SIN-1 — Guante sintético de ensayo 1, característica: «Guante sintético 100% hipoalergénico.» (${URL}1)`,
    `- SIN-2 — Guante sintético 100% hipoalergénico, nombre (retenido): «Guante sintético 100% hipoalergénico» (${URL}2)`,
  ]);
});

test('el importador escribe cada cuenta con la coma de los miles desde 1,000, como el sitio: el resumen, el informe y lo que lo detiene', async () => {
  const report = sample();
  Object.assign(report, { pagesRead: 1500, written: 1234 });
  for (let n = 0; n < 1000; n += 1) report.held.push({ title: `Guante sintético retenido ${n}`, url: `${URL}r${n}`, reason: 'el fabricante no publica un código para este producto' });
  report.blocks = countBlocks(Array.from({ length: 1100 }, () => ({ description: 'x' })));
  assert.deepEqual(renderSummary(report, { simulate: true, photos: 1001 }).slice(0, 3), [
    'Golden Eagle (golden-eagle): 1,500 páginas leídas.',
    'Fichas escritas: 1,234 (con foto: 1,001; conservadas de antes: 0; reemplazadas: 0; retiradas: 0).',
    'Omitidas: 1 · fuera de las diez categorías del sitio: 1 · retenidas: 1,002 · avisos de la revisión: 1.',
  ]);
  const text = renderReport(report, []);
  assert.match(text, /- Páginas leídas: 1,500 /);
  assert.match(text, /- Retenidas: 1,002\n/);
  assert.match(text, /descripción 1,100 · /);
  // Una descarga que da muchas menos fichas que las 1,250 del archivo se detiene; el mensaje lleva la coma.
  const existing = { products: Array.from({ length: 1250 }, (_, n) => ({ id: `golden-eagle-sin-${n}`, name: `Guante sintético ${n}`, source: { url: `${URL}${n}` } })) };
  const { stops } = transformRows({
    brand: { id: 'golden-eagle', name: 'Golden Eagle' }, module: { settings: { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } } } }, rows: [],
    registry: await readJson('research/Sercom_Active_Fuentes_Catalogos.json'), brands: await readJson('src/data/brands.json'),
    handWritten: { schemaVersion: 1, categories: (await readJson('src/data/catalog.json')).categories, products: [] }, existing,
  });
  assert.ok(stops.some(stop => stop.startsWith('La descarga parece incompleta: esta vez salen 0 fichas de lo bajado y el archivo de golden-eagle tiene 1,250.')), stops.join('\n'));
});
