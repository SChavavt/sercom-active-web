// Los resultados del catálogo en el navegador: la página de los resultados en el estado y en la dirección, la vuelta
// desde una ficha, el orden de los resultados y las clases del paginador de los resultados. Los productos son sintéticos
// de prueba; las listas esperadas se escriben aquí a mano.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCatalogState, catalogHref, catalogReturnHref, clampPage, emptyFilters, facetText, PAGE_PARAM, pageParam, parseCatalogState,
} from '../src/lib/catalog-filters.mjs';
import { pagerItemClass, pagerSequence } from '../src/lib/pagination.mjs';
import { filterProducts, orderResults, searchText } from '../src/lib/search.mjs';

const filters = (categoria = [], marca = []) => ({ categoria, marca });

test('la página de los resultados se lee de «pagina»: un entero de 2 en adelante, escrito con cifras; lo demás es 1', () => {
  assert.equal(PAGE_PARAM, 'pagina');
  assert.equal(parseCatalogState('?q=guante&pagina=3').page, 3);
  assert.equal(parseCatalogState('?categoria=manos&pagina=12').page, 12);
  // Mal formada, cero, uno, negativa, con ceros delante, decimal, con letras, vacía o repetida (cuenta la primera).
  for (const value of ['', '0', '1', '-3', '02', '2.5', '2e1', 'dos', ' 2', '2 ', '+2', '0x2', '%32x']) {
    assert.equal(parseCatalogState(`?q=guante&pagina=${encodeURIComponent(value)}`).page, 1, JSON.stringify(value));
  }
  assert.equal(parseCatalogState('?q=guante&pagina=4&pagina=9').page, 4);
  // Sin búsqueda ni filtros también se lee (la página fija del catálogo es otra dirección: catalogHref no la escribe).
  assert.equal(parseCatalogState('?pagina=5').page, 5);
  // Una cifra enorme cuenta como un millón; al mostrarla se lleva a la última página (clampPage).
  assert.equal(parseCatalogState('?q=a&pagina=99999999999').page, 1000000);
  assert.equal(pageParam('9'.repeat(400)), 1000000);
  assert.equal(pageParam('9999999'), 1000000);
  assert.equal(pageParam('1000000'), 1000000);
  for (const value of [undefined, null, 3, {}, []]) assert.equal(pageParam(value), 1, String(value));
});

test('clampPage lleva la página a las que hay: más allá de la última, la última; sin resultados, la 1', () => {
  assert.equal(clampPage(1, 5), 1);
  assert.equal(clampPage(5, 5), 5);
  assert.equal(clampPage(6, 5), 5);
  assert.equal(clampPage(1000000, 42), 42);
  assert.equal(clampPage(3, 0), 1);
  assert.equal(clampPage(0, 3), 1);
  assert.equal(clampPage(-2, 3), 1);
  assert.equal(clampPage(Number.NaN, 3), 1);
  assert.equal(clampPage(2.7, 3), 2);
});

test('catalogHref escribe «pagina» al final, solo de la 2 en adelante y solo con una búsqueda o un filtro', () => {
  assert.equal(catalogHref({ query: 'guante', filters: emptyFilters(), page: 2 }), '/catalogo/?q=guante&pagina=2');
  assert.equal(catalogHref({ query: 'guante', filters: filters(['manos'], ['marca-alfa']), page: 7 }), '/catalogo/?q=guante&categoria=manos&marca=marca-alfa&pagina=7');
  assert.equal(catalogHref({ query: '', filters: filters(['manos']), page: 3 }), '/catalogo/?categoria=manos&pagina=3');
  assert.equal(catalogHref({ query: 'guante', filters: emptyFilters(), page: 1 }), '/catalogo/?q=guante');
  // Sin búsqueda ni filtros no hay resultados que paginar: nunca lleva a una página fija ni a /catalogo/?pagina=.
  assert.equal(catalogHref({ query: '', filters: emptyFilters(), page: 5 }), '/catalogo/');
  assert.equal(catalogHref({ query: '%%', filters: emptyFilters(), page: 5 }), '/catalogo/');
  // Una página que no es un entero de 2 en adelante no se escribe.
  for (const page of [0, -1, 1, 1.5, Number.NaN, 'dos', null, undefined]) assert.equal(catalogHref({ query: 'casco', filters: emptyFilters(), page }), '/catalogo/?q=casco', String(page));
});

test('la dirección con su página va y vuelve sin cambiar el estado', () => {
  const states = [
    { query: 'guante', filters: filters(), page: 2 },
    { query: 'casco amarillo', filters: filters(['cabeza']), page: 9 },
    { query: '', filters: filters(['manos', 'cabeza'], ['marca-alfa']), page: 41 },
  ];
  for (const state of states) {
    const back = parseCatalogState(catalogHref(state).split('?')[1]);
    assert.deepEqual(back, state, catalogHref(state));
  }
});

test('«Catálogo» en una ficha vuelve a los resultados con su página o a la página fija de donde venía el visitante', () => {
  assert.equal(catalogReturnHref('/catalogo/', '?q=guante&pagina=3'), '/catalogo/?q=guante&pagina=3');
  assert.equal(catalogReturnHref('/catalogo/', '?categoria=manos&marca=marca-alfa&pagina=2'), '/catalogo/?categoria=manos&marca=marca-alfa&pagina=2');
  // Lo que no es un estado se reescribe con los parámetros conocidos.
  assert.equal(catalogReturnHref('/catalogo/', '?q=guante&pagina=02&utm=x&categoria=MANOS'), '/catalogo/?q=guante');
  assert.equal(catalogReturnHref('/catalogo/', ''), '/catalogo/');
  assert.equal(catalogReturnHref('/catalogo/pagina/7/', ''), '/catalogo/pagina/7/');
  assert.equal(catalogReturnHref('/catalogo/pagina/7/', '?q=x'), '/catalogo/pagina/7/');
  for (const path of ['/catalogo/pagina/1/', '/catalogo/pagina/0/', '/catalogo/pagina/07/', '/catalogo/pagina/x/', '/catalogo/pagina/7', '/categorias/manos/', '/', '/productos/a/']) {
    assert.equal(catalogReturnHref(path, '?q=guante'), null, path);
  }
  assert.equal(catalogReturnHref(undefined, '?q=guante'), null);
});

// Productos sintéticos de prueba, en el orden del catálogo.
const product = (id, name, code, fields = {}) => ({
  id, name, code, brandId: 'marca-alfa', brandName: 'Marca Alfa', categoryIds: ['manos'], categoryNames: ['Protección de manos'], variants: [], ...fields,
});
const list = [
  product('a', 'Guante de nitrilo 11-730 reforzado', 'SP-11-730-R'),
  product('b', 'Casco de seguridad', 'SP-200', { categoryIds: ['cabeza'], categoryNames: ['Protección de cabeza'] }),
  product('c', 'Guante anticorte', '11-730'),
  product('d', 'Guante de carnaza', 'SP-300', { variants: [{ code: 'SP-300-9', label: 'Talla 9' }, { code: '11-730', label: 'Talla 10' }] }),
  product('e', 'Guante anticorte', 'SP-400', { brandId: 'marca-beta', brandName: 'Marca Beta' }),
  product('f', 'Lente claro', ''),
];
const ids = products => products.map(item => item.id);
/** Lo que el navegador muestra: los que coinciden con la búsqueda y los filtros, en el orden de los resultados. */
const shown = (query, chosen = filters()) => {
  const items = list.map(item => ({ search: searchText(item), facets: facetText(item) }));
  const { visible } = applyCatalogState(items, { query, filters: chosen }, [{ param: 'categoria', label: '', options: [] }, { param: 'marca', label: '', options: [] }]);
  return ids(orderResults(list.filter((_, index) => visible[index]), query));
};

test('el orden de los resultados: primero los que la búsqueda nombra exactamente, después los demás, en el orden del catálogo', () => {
  // Un código igual a la búsqueda entre productos que solo lo contienen: «c» (su código) y «d» (el de una variante) van
  // primero, en su orden; «a» lo lleva en el nombre y en su código, sin ser el suyo.
  assert.deepEqual(ids(orderResults(list, '11-730')), ['c', 'd', 'a', 'b', 'e', 'f']);
  // Con o sin separadores, como se comparan los códigos.
  assert.deepEqual(ids(orderResults(list, '11730')), ['c', 'd', 'a', 'b', 'e', 'f']);
  assert.deepEqual(ids(orderResults(list, '11 730')), ['c', 'd', 'a', 'b', 'e', 'f']);
  // El código de una variante.
  assert.deepEqual(ids(orderResults(list, 'sp-300-9')), ['d', 'a', 'b', 'c', 'e', 'f']);
  // Un nombre de varias palabras, sin acentos ni mayúsculas: dos productos que se llaman igual, en su orden.
  assert.deepEqual(ids(orderResults(list, 'GUANTE ANTICORTE')), ['c', 'e', 'a', 'd', 'b', 'f']);
  assert.deepEqual(ids(orderResults(list, 'casco de seguridad')), ['b', 'a', 'c', 'd', 'e', 'f']);
  // Ninguno nombrado exactamente: primero los que son un guante, en el orden del catálogo; los que no tienen la palabra
  // (aquí llegan todos, también los que no coinciden) van después, en su orden.
  assert.deepEqual(ids(orderResults(list, 'guante')), ['a', 'c', 'd', 'e', 'b', 'f']);
  assert.deepEqual(ids(orderResults(list, 'anticorte guante')), ['c', 'e', 'a', 'd', 'b', 'f']);
  // Sin búsqueda, o con una que no lo es: el orden del catálogo.
  assert.deepEqual(ids(orderResults(list, '')), ['a', 'b', 'c', 'd', 'e', 'f']);
  assert.deepEqual(ids(orderResults(list, '%%')), ['a', 'b', 'c', 'd', 'e', 'f']);
  // Devuelve una lista nueva; la de entrada no cambia.
  const copy = [...list];
  orderResults(list, '11-730');
  assert.deepEqual(list, copy);
});

test('el orden con la búsqueda y los filtros, como lo muestra el catálogo', () => {
  assert.deepEqual(shown('11-730'), ['c', 'd', 'a']);
  assert.deepEqual(shown('guante anticorte'), ['c', 'e']);
  assert.deepEqual(shown('guante'), ['a', 'c', 'd', 'e']);
  // Con un filtro: el filtro quita, nunca reordena.
  assert.deepEqual(shown('11-730', filters(['manos'], ['marca-alfa'])), ['c', 'd', 'a']);
  assert.deepEqual(shown('guante anticorte', filters([], ['marca-beta'])), ['e']);
  assert.deepEqual(shown('guante', filters([], ['marca-alfa'])), ['a', 'c', 'd']);
  // Solo filtros: el orden del catálogo.
  assert.deepEqual(shown('', filters(['manos'])), ['a', 'c', 'd', 'e', 'f']);
});

// Productos sintéticos para el principio de palabra: la consulta puede estar al principio de una palabra o solo dentro
// de una.
const words = [
  product('w1', 'Orejera Ecónomica sintética', 'W-1', { categoryIds: ['auditiva'], categoryNames: ['Protección auditiva'] }),
  product('w2', 'Cono sintético naranja', 'W-2', { categoryIds: ['vial'], categoryNames: ['Vial'] }),
  product('w3', 'Guante de carnaza económica', 'W-3'),
  product('w4', 'Base para cono sintético', 'W-4', { categoryIds: ['vial'], categoryNames: ['Vial'] }),
  product('w5', 'Soporte multicono', 'W-5', { categoryIds: ['vial'], categoryNames: ['Vial'] }),
  product('w6', 'Cono', 'CONO-6', { categoryIds: ['vial'], categoryNames: ['Vial'] }),
  product('w7', 'Malla de seguridad', 'W-7', { variants: [{ code: 'W-7-NAR', label: 'Naranja cono' }], categoryIds: ['vial'], categoryNames: ['Vial'] }),
];
const wordOrder = query => {
  const items = words.map(item => ({ search: searchText(item), facets: facetText(item) }));
  const { visible } = applyCatalogState(items, { query, filters: filters() }, [{ param: 'categoria', label: '', options: [] }, { param: 'marca', label: '', options: [] }]);
  return ids(orderResults(words.filter((_, index) => visible[index]), query));
};

test('después de los nombrados exactamente, los productos donde cada palabra empieza una palabra; después, los que la tienen solo dentro de una', () => {
  // «cono»: w6 se llama así (exacto); w2, w4 y w7 (su variante «Naranja cono») la tienen al principio de una palabra; w1
  // («Ecónomica»), w3 («económica») y w5 («multicono») solo dentro de una. Cada grupo en el orden del catálogo.
  assert.deepEqual(wordOrder('cono'), ['w6', 'w2', 'w4', 'w7', 'w1', 'w3', 'w5']);
  // Al revés: «econom» empieza «Ecónomica» y «económica»; ninguno la tiene solo dentro.
  assert.deepEqual(wordOrder('econom'), ['w1', 'w3']);
  // Varias palabras: cada una debe empezar una palabra. «cono sint»: w2 y w4 tienen las dos al principio; w1 tiene
  // «sint» al principio pero «cono» solo dentro, y va después. w5 no tiene «sint» y no coincide.
  assert.deepEqual(wordOrder('cono sint'), ['w2', 'w4', 'w1']);
  // El plural: «conos» busca también «cono» (4 letras: al principio de una palabra). Primero los que son un cono (w2 y
  // w6), después la base para cono y la malla que lo mencionan.
  assert.deepEqual(wordOrder('conos'), ['w2', 'w6', 'w4', 'w7']);
  // Un código sin separadores empieza su forma compacta: «cono6» nombra exactamente el CONO-6.
  assert.deepEqual(wordOrder('cono6'), ['w6']);
  // La función con su texto: el navegador pasa el texto que ya calculó, y da lo mismo.
  const texts = new Map(words.map(item => [item, searchText(item)]));
  assert.deepEqual(ids(orderResults(words, 'cono', item => texts.get(item) ?? '')), ids(orderResults(words, 'cono')));
});

test('los productos que SON lo que se busca van antes que los que solo lo mencionan, y las palabras de su ficha van al final', () => {
  const cabeza = { categoryIds: ['cabeza'], categoryNames: ['Protección de cabeza'] };
  const helmets = [
    product('suspension', 'Suspensión de cuatro puntos para casco', 'H-1', cabeza),
    product('lampara', 'Lámpara sintética', 'H-2', { ...cabeza, keywords: ['casco', 'led'] }),
    product('v-gard', 'V-Gard 930 Casco sintético sin ventilación', 'H-3', cabeza),
    product('casco', 'Casco sintético', 'H-4', { ...cabeza, variants: [{ code: 'H-4-A', label: 'Amarillo' }, { code: 'H-4-B', label: 'Azul' }] }),
    product('barbiquejo', 'Barbiquejo amarillo para casco', 'H-5', cabeza),
    product('ficha', 'Modelo H-6', 'H-6', { ...cabeza, keywords: ['casco!', 'polietileno'] }),
    product('goggle', 'Goggle montable en casco', 'H-7', cabeza),
  ];
  const order = query => {
    const matches = filterProducts(helmets, query);
    return ids(orderResults(matches, query));
  };
  // Primero el que empieza por «casco»; después los que lo dicen antes de la primera palabra de relleno (o cuya ficha dice
  // que lo son: «casco!»); después los que lo mencionan en su nombre, y al final el que solo lo lleva en su ficha.
  assert.deepEqual(order('casco'), ['casco', 'v-gard', 'ficha', 'suspension', 'barbiquejo', 'goggle', 'lampara']);
  assert.deepEqual(order('cascos'), order('casco'));
  // La primera palabra de la consulta es la cosa: el casco que se hace en amarillo antes que el barbiquejo amarillo.
  assert.deepEqual(order('casco amarillo'), ['casco', 'barbiquejo']);
  assert.deepEqual(order('barbiquejo casco'), ['barbiquejo']);
  // «sin ventilación» son dos palabras juntas, y «ventilación» sola no encuentra el casco que no la tiene.
  assert.deepEqual(order('casco sin ventilacion'), ['v-gard']);
  assert.deepEqual(order('casco con ventilacion'), []);
  // Las palabras de relleno no cuentan y las que valen para casi todo no filtran.
  assert.deepEqual(order('un casco de seguridad para el trabajo'), order('casco'));
  // Un sinónimo de una sola dirección va después de lo que se escribió.
  const masks = [
    product('respirador', 'Respirador desechable sintético', 'M-1', { categoryIds: ['respiratoria'], categoryNames: ['Protección respiratoria'] }),
    product('cubrebocas', 'Cubrebocas sintético', 'M-2', { categoryIds: ['respiratoria'], categoryNames: ['Protección respiratoria'] }),
  ];
  assert.deepEqual(ids(orderResults(masks, 'tapabocas')), ['cubrebocas', 'respirador']);
});

test('pagerItemClass: lo que solo se ve en el paginador ancho, solo en el angosto, o en los dos', () => {
  assert.equal(pagerItemClass({ wide: true, narrow: true }), undefined);
  assert.equal(pagerItemClass({ wide: true, narrow: false }), 'pager__wide');
  assert.equal(pagerItemClass({ wide: false, narrow: true }), 'pager__narrow');
  // En la secuencia de la página 4 de 11: ancho 1 2 3 4 5 6 … 11; angosto 1 … 3 4 5 … 11.
  assert.deepEqual(pagerSequence(4, 11).map(item => ('gap' in item ? '…' : String(item.page)) + (pagerItemClass(item) ? `:${pagerItemClass(item)}` : '')),
    ['1', '2:pager__wide', '…:pager__narrow', '3', '4', '5', '6:pager__wide', '…', '11']);
});
