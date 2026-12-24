// Lo que devuelven en el catálogo real las búsquedas que hace un comprador: la primera página es de lo que se busca. Se
// leen los datos del repositorio, así que se pide qué son los primeros resultados y no cuáles ni cuántos: un catálogo
// distinto las cumple igual. Una búsqueda cuyo producto dejara de estar en el catálogo no se revisa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { filterProducts, orderResults, searchText } from '../src/lib/search.mjs';
import { productKeywords } from '../src/lib/search-keywords.mjs';
import { createSiteData } from '../src/lib/site-data-core.mjs';
import { normalizeText } from '../src/lib/text.mjs';
import { loadProjectData } from './helpers.mjs';

const { brands, catalog, examples } = await loadProjectData();
const products = createSiteData({ mode: 'production', catalog, brands, exampleProducts: examples }).products
  .map(product => ({ ...product, keywords: productKeywords(product) }));
const results = query => orderResults(filterProducts(products, query), query);
/** Lo publicado de una ficha, normalizado: lo que un comprador lee en ella, con sus categorías. */
const published = product => normalizeText([product.name, ...product.categoryNames, product.summary, ...product.characteristics,
  ...product.specifications.map(({ name, value }) => `${name}: ${value}`), ...product.standards, ...product.variants.map(({ label }) => label)].join(' ¶ '));

/** Los primeros resultados que se revisan. */
const FIRST = 8;
// [búsqueda, qué debe decir el nombre de los primeros, qué debe decir la ficha de todos (si hay algo que exigir)]
const QUERIES = [
  ['cubrebocas', /mascarilla|respirador|cubrebocas/, /desechable|n95/],
  ['tapabocas', /mascarilla|respirador|cubrebocas/, /desechable|n95/],
  ['zapatos de seguridad', /bota|borcegui|zapato|calzado/],
  ['gogles', /goggle/],
  ['lentes', /lente|gafa|anteojo/],
  ['careta para soldar', /careta|mascara/, /sold/],
  ['guantes para soldar', /guante|\bgte\b/, /sold/],
  ['bota con casquillo de acero', /bota|borcegui/, /casquillo|puntera/],
  ['botas con casquillo', /bota|borcegui/, /casquillo|puntera/],
  ['guantes de nitrilo', /guante|\bgte\b/, /nitrilo/],
  ['guantes anticorte', /guante|\bgte\b/, /corte/],
  ['chaleco reflejante', /chaleco/, /reflejante|reflectiv|reflectante|visibilidad|\bhv\b/],
  ['guantes de carnaza', /guante|\bgte\b/, /carnaza/],
  ['guantes desechables', /guante|\bgte\b/, /desechable/],
  ['casco', /casco/],
  ['cascos', /casco/],
  ['casco amarillo', /casco/, /amarill/],
  ['arnes', /arnes/],
  ['faja', /faja|sacrolumbar/],
  ['impermeable', /impermeable/],
  ['tapones', /tapon/],
  ['orejeras', /orejera/],
  ['respirador', /respirador/],
  ['overol', /overol/],
  ['conos', /cono/],
  ['cinta de precaucion', /cinta/],
];
/** Lo que no debe ir entre los primeros de una búsqueda aunque su nombre la mencione. */
const ACCESSORY = /^(?:suspension|barbiquejo|barboquejo|clip|soporte(?! sacrolumbar)|armazon|kit|bolsa|dispensador|mica|repuesto|accesorios?)\b/;

test('cada búsqueda habitual da una primera página de lo que se busca', () => {
  for (const [query, name, page] of QUERIES) {
    if (!products.some(product => name.test(normalizeText(product.name)))) continue;
    const found = results(query);
    assert.ok(found.length > 0, `«${query}» no da ningún resultado`);
    for (const product of found.slice(0, FIRST)) {
      assert.match(normalizeText(product.name), name, `«${query}» pone entre los primeros «${product.name}»`);
      assert.doesNotMatch(normalizeText(product.name), ACCESSORY, `«${query}» pone entre los primeros un accesorio: «${product.name}»`);
    }
    if (page) for (const product of found) assert.match(published(product), page, `«${query}» encuentra «${product.name}», que no lo dice`);
  }
});

test('ningún barbiquejo, suspensión ni accesorio va antes que un casco', () => {
  const names = results('casco').map(product => normalizeText(product.name));
  const firstOther = names.findIndex(name => !/\bcascos?\b/.test(name.split(/ (?:para|de|con|sin|en) /)[0]));
  const last = names.findLastIndex(name => /^cascos?\b/.test(name));
  assert.ok(firstOther === -1 || last < firstOther, `«${names[firstOther]}» va antes que «${names[last]}»`);
});

test('un código exacto va primero, con separadores o sin ellos', () => {
  const coded = products.filter(product => product.code.length >= 5 && /\d/.test(product.code));
  for (const product of coded.filter((_, at) => at % 97 === 0)) {
    for (const query of [product.code, product.code.toLowerCase(), product.code.replace(/[^\p{L}\p{N}]/gu, '')]) {
      assert.equal(searchText(results(query)[0] ?? products[0]).includes(normalizeText(product.code)), true, query);
    }
  }
});

test('lo que no está en el catálogo da cero, no algo parecido', () => {
  for (const [query, word] of [['extintor', /extintor/], ['botiquin', /botiquin/], ['guantes dielectricos', /guantes? dielectric/], ['silla', /\bsillas?\b/]]) {
    if (products.some(product => word.test(published(product)))) continue;
    assert.deepEqual(results(query).map(product => product.name), [], query);
  }
});

test('las palabras de las fichas no hacen pesado el índice', () => {
  const list = products.map(product => product.keywords);
  const table = new Set(list.flat());
  // 382 palabras distintas y 5 por producto el 2026-12-24: el límite avisa si una lista nueva lo dispara.
  assert.ok(table.size <= 600, `${table.size} palabras distintas`);
  assert.ok(list.flat().length <= products.length * 8, `${(list.flat().length / products.length).toFixed(1)} palabras por producto`);
});
