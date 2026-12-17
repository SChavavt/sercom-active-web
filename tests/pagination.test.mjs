import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCount, PAGE_SIZE, pageCount, pageRange, pagerItems, pagerSentence, pagerSequence, pageSlice } from '../src/lib/pagination.mjs';
import { routes } from '../src/lib/routes.mjs';

test('páginas de 48: 12 filas de 4, 16 de 3 y 24 de 2', () => {
  assert.equal(PAGE_SIZE, 48);
  for (const perRow of [4, 3, 2]) assert.equal(PAGE_SIZE % perRow, 0, `${perRow} por fila`);
});

test('pageCount: cuántas páginas necesita un listado, también en los bordes', () => {
  const cases = [[0, 1], [1, 1], [47, 1], [48, 1], [49, 2], [96, 2], [97, 3], [512, 11], [1854, 39]];
  for (const [total, pages] of cases) assert.equal(pageCount(total), pages, `${total} productos`);
  // Con páginas pequeñas.
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(total => pageCount(total, 3)), [1, 1, 1, 1, 2, 2, 2, 3]);
  // Lo que no es un número entero no rompe nada.
  assert.equal(pageCount(-5), 1);
  assert.equal(pageCount(Number.NaN), 1);
  assert.equal(pageCount(48.9), 1);
});

test('pageSlice: los productos de cada página, sin repetir ni perder ninguno', () => {
  for (const total of [0, 1, 48, 49, 96, 97]) {
    const list = Array.from({ length: total }, (_, index) => index);
    const pages = Array.from({ length: pageCount(total) }, (_, index) => pageSlice(list, index + 1));
    assert.deepEqual(pages.flat(), list, `${total} productos`);
    // Todas las páginas tienen 48, salvo la última, que tiene de 1 a 48 (o ninguno, en un listado vacío).
    pages.slice(0, -1).forEach(page => assert.equal(page.length, 48));
    assert.ok(pages.at(-1).length <= 48 && (total === 0 || pages.at(-1).length >= 1));
    assert.deepEqual(pageSlice(list, pageCount(total) + 1), [], 'después de la última');
  }
  const list = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(pageSlice(list, 1, 2), ['a', 'b']);
  assert.deepEqual(pageSlice(list, 3, 2), ['e']);
  assert.deepEqual(pageSlice(list, 0, 2), []);
  assert.deepEqual(pageSlice(list, -1, 2), []);
  assert.deepEqual(pageSlice(list, 1.5, 2), ['a', 'b']);
});

test('pageRange: el primero y el último de cada página', () => {
  assert.deepEqual(pageRange(1, 1), { first: 1, last: 1 });
  assert.deepEqual(pageRange(1, 48), { first: 1, last: 48 });
  assert.deepEqual(pageRange(2, 49), { first: 49, last: 49 });
  assert.deepEqual(pageRange(2, 96), { first: 49, last: 96 });
  assert.deepEqual(pageRange(3, 97), { first: 97, last: 97 });
  assert.deepEqual(pageRange(2, 512), { first: 49, last: 96 });
  assert.deepEqual(pageRange(11, 512), { first: 481, last: 512 });
  assert.equal(pageRange(1, 0), null);
  assert.equal(pageRange(3, 96), null);
  assert.equal(pageRange(0, 96), null);
  assert.deepEqual(pageRange(2, 5, 2), { first: 3, last: 4 });
});

test('pagerItems: con 7 páginas o menos, todas; con más, la primera, la última, la actual y dos a cada lado', () => {
  assert.deepEqual(pagerItems(1, 0), []);
  assert.deepEqual(pagerItems(1, 1), [], 'un listado de una página no lleva paginador');
  assert.deepEqual(pagerItems(1, 2), [1, 2]);
  assert.deepEqual(pagerItems(4, 7), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(pagerItems(1, 8), [1, 2, 3, 'gap', 8]);
  assert.deepEqual(pagerItems(8, 8), [1, 'gap', 6, 7, 8]);
  assert.deepEqual(pagerItems(4, 8), [1, 2, 3, 4, 5, 6, 'gap', 8]);
  assert.deepEqual(pagerItems(5, 11), [1, 'gap', 3, 4, 5, 6, 7, 'gap', 11]);
  assert.deepEqual(pagerItems(11, 38), [1, 'gap', 9, 10, 11, 12, 13, 'gap', 38]);
  assert.deepEqual(pagerItems(37, 38), [1, 'gap', 35, 36, 37, 38]);
  // Una página fuera del listado se lleva a la más cercana.
  assert.deepEqual(pagerItems(0, 11), [1, 2, 3, 'gap', 11]);
  assert.deepEqual(pagerItems(99, 11), [1, 'gap', 9, 10, 11]);
  // Nunca dos «…» seguidos, nunca un número repetido, siempre en orden y siempre con la actual.
  for (let count = 2; count <= 40; count += 1) {
    for (let current = 1; current <= count; current += 1) {
      const items = pagerItems(current, count);
      const numbers = items.filter(item => item !== 'gap');
      assert.ok(numbers.includes(current) && numbers.includes(1) && numbers.includes(count), `${current} de ${count}`);
      assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b));
      assert.equal(new Set(numbers).size, numbers.length);
      items.forEach((item, index) => {
        if (item === 'gap') assert.ok(items[index + 1] !== 'gap' && index > 0 && index < items.length - 1, `${current} de ${count}`);
      });
    }
  }
});

test('la frase del paginador, con la coma de miles desde 1,000', () => {
  assert.deepEqual([0, 7, 999, 1000, 1854, 12000, 123456].map(formatCount), ['0', '7', '999', '1,000', '1,854', '12,000', '123,456']);
  // Con más de un grupo de miles, una coma entre cada grupo de tres cifras.
  assert.deepEqual([1000000, 1234567, 12345678, 123456789, 1234567890].map(formatCount), ['1,000,000', '1,234,567', '12,345,678', '123,456,789', '1,234,567,890']);
  assert.equal(pagerSentence(2, 512), 'Página 2 de 11 · productos 49 a 96 de 512');
  assert.equal(pagerSentence(1, 49), 'Página 1 de 2 · productos 1 a 48 de 49');
  assert.equal(pagerSentence(2, 49), 'Página 2 de 2 · producto 49 de 49');
  assert.equal(pagerSentence(39, 1854), 'Página 39 de 39 · productos 1,825 a 1,854 de 1,854');
  assert.equal(pagerSentence(3, 96), '');
});

test('las direcciones de las páginas: la 1 es la del listado, nunca /pagina/1/', () => {
  assert.equal(routes.categoryPage('manos', 1), routes.category('manos'));
  assert.equal(routes.categoryPage('manos', 2), '/categorias/manos/pagina/2/');
  assert.equal(routes.categoryPage('manos', 11), '/categorias/manos/pagina/11/');
  assert.equal(routes.brandPage('mcr-safety', 1), routes.brand('mcr-safety'));
  assert.equal(routes.brandPage('mcr-safety', 3), '/marcas/mcr-safety/pagina/3/');
  for (const page of [0, -2, Number.NaN, 1.4]) {
    assert.equal(routes.categoryPage('manos', page), '/categorias/manos/', String(page));
    assert.equal(routes.brandPage('mcr-safety', page), '/marcas/mcr-safety/', String(page));
  }
  // Un número con decimales cuenta por su parte entera.
  assert.equal(routes.categoryPage('manos', 2.7), '/categorias/manos/pagina/2/');
});

test('las direcciones de las páginas del catálogo: la 1 es /catalogo/, las demás /catalogo/pagina/{n}/', () => {
  assert.equal(routes.catalogPage(1), routes.catalog);
  assert.equal(routes.catalogPage(1), '/catalogo/');
  assert.equal(routes.catalogPage(2), '/catalogo/pagina/2/');
  assert.equal(routes.catalogPage(42), '/catalogo/pagina/42/');
  for (const page of [0, -2, Number.NaN, 1.4, '', null, undefined, 'dos']) assert.equal(routes.catalogPage(page), '/catalogo/', String(page));
  assert.equal(routes.catalogPage(7.9), '/catalogo/pagina/7/');
  assert.equal(routes.catalogPage('3'), '/catalogo/pagina/3/');
});

/** Lo que se ve de una secuencia en un tamaño: los números y «…». */
const seen = (sequence, size) => sequence.filter(item => item[size]).map(item => ('gap' in item ? '…' : item.page)).join(' ');

test('pagerSequence: el ancho es pagerItems; el angosto, la primera, la última y una a cada lado, con sus propios «…»', () => {
  const cases = [
    // [actual, páginas, ancho, angosto]
    [6, 11, '1 … 4 5 6 7 8 … 11', '1 … 5 6 7 … 11'],
    [4, 11, '1 2 3 4 5 6 … 11', '1 … 3 4 5 … 11'],
    [3, 11, '1 2 3 4 5 … 11', '1 2 3 4 … 11'],
    [1, 11, '1 2 3 … 11', '1 2 … 11'],
    [11, 11, '1 … 9 10 11', '1 … 10 11'],
    [9, 11, '1 … 7 8 9 10 11', '1 … 8 9 10 11'],
    [8, 10, '1 … 6 7 8 9 10', '1 … 7 8 9 10'],
    // Con siete páginas o menos, todas en los dos.
    [4, 7, '1 2 3 4 5 6 7', '1 2 3 4 5 6 7'],
    [2, 2, '1 2', '1 2'],
  ];
  for (const [current, count, wide, narrow] of cases) {
    const sequence = pagerSequence(current, count);
    assert.equal(seen(sequence, 'wide'), wide, `${current} de ${count}, ancho`);
    assert.equal(seen(sequence, 'narrow'), narrow, `${current} de ${count}, angosto`);
    // El ancho es exactamente pagerItems.
    assert.equal(seen(sequence, 'wide'), pagerItems(current, count).map(item => (item === 'gap' ? '…' : item)).join(' '));
  }
  assert.deepEqual(pagerSequence(1, 1), []);
  // El angosto nunca pasa de siete celdas.
  for (let count = 8; count <= 40; count += 1) for (let current = 1; current <= count; current += 1) assert.ok(pagerSequence(current, count).filter(item => item.narrow).length <= 7, `${current} de ${count}`);
});

test('formatCount es la única forma de escribir una cuenta: ningún programa del sitio ni de scripts/ usa toLocaleString', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const root = new URL('..', import.meta.url).pathname;
  const found = [];
  for (const folder of ['src', 'scripts']) {
    for (const entry of await readdir(join(root, folder), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.(?:mjs|js|ts|astro)$/.test(entry.name)) continue;
      const path = join(entry.parentPath, entry.name);
      if ((await readFile(path, 'utf8')).includes('toLocaleString(')) found.push(path.slice(root.length));
    }
  }
  assert.deepEqual(found, []);
});
