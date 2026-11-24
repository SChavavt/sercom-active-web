import test from 'node:test';
import assert from 'node:assert/strict';
import { compareProducts, following, groupInOrder, orderBrandListing, orderCatalog, orderCategoryListing, pickDistinct, roundRobin } from '../src/lib/product-order.mjs';

// Productos sintéticos de prueba: solo lo que lee el orden. Las marcas y las categorías son las de un catálogo
// inventado («marca-a», «cascos»…), no las del sitio.
const BRANDS = ['marca-a', 'marca-b', 'marca-c'];
const CATEGORIES = ['cascos', 'guantes', 'lentes'];
/** @returns {{ id: string, name: string, brandId: string | null, categoryIds: string[], image: unknown, isExample: boolean }} */
const item = (id, brandId, categoryIds, { name = id, photo = false, example = false } = {}) => ({
  id, name, brandId, categoryIds, image: photo ? { file: `${id}.jpg` } : null, isExample: example,
});
const ids = list => list.map(product => product.id);

/** Un barajado que se puede repetir (generador lineal congruente con una semilla). */
function shuffled(list, seed) {
  const copy = [...list];
  let state = seed;
  for (let index = copy.length - 1; index > 0; index -= 1) {
    state = (state * 1103515245 + 12345) % 2147483648;
    const other = state % (index + 1);
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

test('roundRobin: uno de cada grupo por turnos; un grupo que se acaba deja su turno', () => {
  assert.deepEqual(roundRobin([['a1', 'a2', 'a3'], ['b1'], ['c1', 'c2']]), ['a1', 'b1', 'c1', 'a2', 'c2', 'a3']);
  assert.deepEqual(roundRobin([]), []);
  assert.deepEqual(roundRobin([[], ['b1', 'b2']]), ['b1', 'b2']);
  assert.deepEqual(roundRobin([['a1']]), ['a1']);
});

test('groupInOrder: los grupos en el orden pedido; una clave desconocida va después, por orden alfabético', () => {
  const list = ['b:1', 'z:1', 'a:1', 'b:2', 'y:1'];
  assert.deepEqual(groupInOrder(list, value => value.split(':')[0], ['a', 'b']), [['a:1'], ['b:1', 'b:2'], ['y:1'], ['z:1']]);
  assert.deepEqual(groupInOrder([], value => value, ['a']), []);
});

test('compareProducts: primero los que tienen foto, después por nombre (cifras como números, sin mayúsculas ni acentos) y por id', () => {
  const list = [
    item('p4', 'marca-a', ['cascos'], { name: 'Guante 10' }),
    item('p3', 'marca-a', ['cascos'], { name: 'Guante 9' }),
    item('p2', 'marca-a', ['cascos'], { name: 'árnes', photo: true }),
    item('p1', 'marca-a', ['cascos'], { name: 'Casco', photo: true }),
    item('p6', 'marca-a', ['cascos'], { name: 'guante 9' }),
    item('p5', 'marca-a', ['cascos'], { name: 'Bota' }),
  ];
  assert.deepEqual(ids([...list].sort(compareProducts)), ['p2', 'p1', 'p5', 'p3', 'p6', 'p4']);
});

// Un catálogo inventado: la marca A con cuatro productos en dos categorías (uno con dos categorías), la B con uno
// solo, la C con tres sin foto; y dos ejemplos de la vista previa (sin marca real).
const CATALOG = [
  item('a-casco-2', 'marca-a', ['cascos'], { name: 'Casco B' }),
  item('a-casco-1', 'marca-a', ['cascos'], { name: 'Casco A', photo: true }),
  item('a-guante-1', 'marca-a', ['guantes', 'cascos'], { name: 'Guante A' }),
  item('a-guante-2', 'marca-a', ['guantes'], { name: 'Guante B', photo: true }),
  item('b-lente', 'marca-b', ['lentes'], { name: 'Lente', photo: true }),
  item('c-casco', 'marca-c', ['cascos'], { name: 'Casco C' }),
  item('c-guante-2', 'marca-c', ['guantes'], { name: 'Guante D' }),
  item('c-guante-1', 'marca-c', ['guantes'], { name: 'Guante C' }),
  item('ejemplo-2', null, ['guantes'], { name: 'Guante de ejemplo 2', example: true }),
  item('ejemplo-1', null, ['cascos', 'guantes'], { name: 'Casco de ejemplo 1', example: true }),
];
const inCategory = id => CATALOG.filter(product => product.categoryIds.includes(id));
const inBrand = id => CATALOG.filter(product => product.brandId === id);

test('listado de una categoría: una marca por turnos, en el orden de las marcas; dentro de una, foto primero y por nombre', () => {
  assert.deepEqual(ids(orderCategoryListing(inCategory('cascos'), BRANDS)), ['a-casco-1', 'c-casco', 'a-casco-2', 'a-guante-1', 'ejemplo-1']);
  assert.deepEqual(ids(orderCategoryListing(inCategory('guantes'), BRANDS)), ['a-guante-2', 'c-guante-1', 'a-guante-1', 'c-guante-2', 'ejemplo-2', 'ejemplo-1']);
  // Una marca con un solo producto.
  assert.deepEqual(ids(orderCategoryListing(inCategory('lentes'), BRANDS)), ['b-lente']);
  // El orden de las marcas manda, no el de los datos.
  assert.deepEqual(ids(orderCategoryListing(inCategory('cascos'), ['marca-c', 'marca-a'])), ['c-casco', 'a-casco-1', 'a-casco-2', 'a-guante-1', 'ejemplo-1']);
});

test('listado de una marca: por categoría, con la primera de cada producto; dentro de una, foto primero y por nombre', () => {
  // «a-guante-1» tiene «guantes» y «cascos»: va con «guantes», la primera de las suyas.
  assert.deepEqual(ids(orderBrandListing(inBrand('marca-a'), CATEGORIES)), ['a-casco-1', 'a-casco-2', 'a-guante-2', 'a-guante-1']);
  assert.deepEqual(ids(orderBrandListing(inBrand('marca-b'), CATEGORIES)), ['b-lente']);
  // Sin ninguna foto: solo por nombre.
  assert.deepEqual(ids(orderBrandListing(inBrand('marca-c'), CATEGORIES)), ['c-casco', 'c-guante-1', 'c-guante-2']);
  assert.deepEqual(ids(orderBrandListing(inBrand('marca-c'), ['guantes', 'cascos'])), ['c-guante-1', 'c-guante-2', 'c-casco']);
});

test('catálogo: una marca por turnos y, dentro de una, sus categorías por turnos; los ejemplos al final, en su orden', () => {
  // Marca A: cascos [a-casco-1, a-casco-2] y guantes [a-guante-2, a-guante-1] alternados → a-casco-1, a-guante-2,
  // a-casco-2, a-guante-1. Marca C: cascos [c-casco] y guantes [c-guante-1, c-guante-2] → c-casco, c-guante-1, c-guante-2.
  assert.deepEqual(ids(orderCatalog(CATALOG, { brandIds: BRANDS, categoryIds: CATEGORIES })), [
    'a-casco-1', 'b-lente', 'c-casco', 'a-guante-2', 'c-guante-1', 'a-casco-2', 'c-guante-2', 'a-guante-1', 'ejemplo-2', 'ejemplo-1',
  ]);
});

test('cada orden lleva cada producto una vez y no cambia si los datos llegan en otro orden', () => {
  const orders = {
    catálogo: list => orderCatalog(list, { brandIds: BRANDS, categoryIds: CATEGORIES }),
    ...Object.fromEntries(CATEGORIES.map(id => [`categoría ${id}`, list => orderCategoryListing(list.filter(product => product.categoryIds.includes(id)), BRANDS)])),
    ...Object.fromEntries(BRANDS.map(id => [`marca ${id}`, list => orderBrandListing(list.filter(product => product.brandId === id), CATEGORIES)])),
  };
  // Solo los productos reales: los ejemplos conservan, a propósito, el orden en que llegan.
  const real = CATALOG.filter(product => !product.isExample);
  for (const [name, order] of Object.entries(orders)) {
    const expected = ids(order(real));
    assert.equal(new Set(expected).size, expected.length, `${name}: sin repetidos`);
    for (const seed of [1, 7, 42, 2026]) assert.deepEqual(ids(order(shuffled(real, seed))), expected, `${name}, barajado ${seed}`);
  }
  assert.deepEqual(ids(orders.catálogo(real)).sort(), ids(real).sort(), 'el catálogo lleva todos los productos');
  // Con muchos productos: todos una vez, y la primera vuelta tiene una marca distinta en cada lugar.
  const many = Array.from({ length: 300 }, (_, index) => item(`p-${index}`, BRANDS[index % 3], [CATEGORIES[index % 2], CATEGORIES[2]], { name: `Producto ${index}`, photo: index % 5 === 0 }));
  const catalog = orderCatalog(shuffled(many, 3), { brandIds: BRANDS, categoryIds: CATEGORIES });
  assert.deepEqual(ids(catalog).sort(), ids(many).sort());
  assert.deepEqual(catalog.slice(0, 3).map(product => product.brandId), BRANDS);
  const listing = orderCategoryListing(shuffled(many, 5).filter(product => product.categoryIds.includes('lentes')), BRANDS);
  assert.equal(listing.length, 300);
  assert.deepEqual(listing.slice(0, 6).map(product => product.brandId), [...BRANDS, ...BRANDS]);
});

test('los ejemplos van después de los productos reales y conservan su orden; sin productos reales, solo ellos', () => {
  const examples = CATALOG.filter(product => product.isExample);
  assert.deepEqual(ids(orderCatalog(examples, { brandIds: BRANDS, categoryIds: CATEGORIES })), ['ejemplo-2', 'ejemplo-1']);
  assert.deepEqual(ids(orderCategoryListing([...examples].reverse(), BRANDS)), ['ejemplo-1', 'ejemplo-2']);
  assert.deepEqual(ids(orderCatalog([examples[0], CATALOG[0], examples[1]], { brandIds: BRANDS, categoryIds: CATEGORIES })), ['a-casco-2', 'ejemplo-2', 'ejemplo-1']);
  assert.deepEqual(orderCatalog([], { brandIds: BRANDS, categoryIds: CATEGORIES }), []);
});

// «Más productos de esta categoría»: los que siguen a un producto en el listado, volviendo al principio.
const row = (...names) => names.map(id => ({ id }));

test('following: los que siguen al producto, volviendo al principio, sin él; si no está, desde el principio', () => {
  const list = row('a', 'b', 'c', 'd', 'e');
  assert.deepEqual(ids([...following(list, 'c')]), ['d', 'e', 'a', 'b']);
  assert.deepEqual(ids([...following(list, 'e')]), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids([...following(list, 'a')]), ['b', 'c', 'd', 'e']);
  // Un retirado no está en el listado.
  assert.deepEqual(ids([...following(list, 'z')]), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(ids([...following(row('a'), 'a')]), []);
  assert.deepEqual(ids([...following([], 'a')]), []);
});

test('pickDistinct: hasta el límite, sin repetidos ni el producto, en el orden de las fuentes; deja de leer al llenar', () => {
  assert.deepEqual(ids(pickDistinct([row('b', 'c'), row('c', 'a', 'd', 'e', 'f')], 4, 'a')), ['b', 'c', 'd', 'e']);
  assert.deepEqual(ids(pickDistinct([row('b'), [], row('b', 'c')], 4)), ['b', 'c']);
  assert.deepEqual(pickDistinct([row('a')], 4, 'a'), []);
  assert.deepEqual(pickDistinct([row('a', 'b')], 0), []);
  // Una fuente que no se acaba: se deja de leer en el cuarto.
  let read = 0;
  function* endless() { for (let index = 0; ; index += 1) { read += 1; yield { id: `p-${index}` }; } }
  const exploded = { [Symbol.iterator]() { throw new Error('la segunda fuente no se lee si la primera alcanza'); } };
  assert.deepEqual(ids(pickDistinct([endless(), exploded], 4)), ['p-0', 'p-1', 'p-2', 'p-3']);
  assert.equal(read, 4);
  // Con el listado de una categoría: los cuatro que siguen al penúltimo vuelven al principio.
  const listing = Array.from({ length: 50 }, (_, index) => ({ id: `p-${index}` }));
  assert.deepEqual(ids(pickDistinct([following(listing, 'p-48')], 4, 'p-48')), ['p-49', 'p-0', 'p-1', 'p-2']);
});
