import test from 'node:test';
import assert from 'node:assert/strict';
import { byProductCount, compareProducts, createMoreProducts, following, groupInOrder, orderBrandListing, orderCatalog, orderCategoryListing, pickDistinct, productCounts, roundRobin } from '../src/lib/product-order.mjs';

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
  // El orden de las marcas manda, no el de los datos, salvo la foto en cada vuelta: con la marca C primero, la primera
  // vuelta es «c-casco» (sin foto) y «a-casco-1» (con foto), y el que tiene foto va antes.
  assert.deepEqual(ids(orderCategoryListing(inCategory('cascos'), ['marca-c', 'marca-a'])), ['a-casco-1', 'c-casco', 'a-casco-2', 'a-guante-1', 'ejemplo-1']);
});

// Tres marcas sintéticas para la foto en cada vuelta: la A sin ninguna foto, la B con una y la C con todas.
const ROUNDS = [
  item('a1', 'marca-a', ['cascos'], { name: 'A 1' }),
  item('a2', 'marca-a', ['cascos'], { name: 'A 2' }),
  item('b1', 'marca-b', ['cascos'], { name: 'B 1', photo: true }),
  item('b2', 'marca-b', ['cascos'], { name: 'B 2' }),
  item('c1', 'marca-c', ['cascos'], { name: 'C 1', photo: true }),
  item('c2', 'marca-c', ['cascos'], { name: 'C 2', photo: true }),
];

test('en cada vuelta de una marca por turnos, los productos con foto van antes que los que no tienen, en el orden de las marcas', () => {
  // Primera vuelta: a1 (sin foto), b1 y c1 (con foto) → b1, c1, a1. Segunda: a2 y b2 (sin foto), c2 (con foto) → c2, a2, b2.
  assert.deepEqual(ids(orderCategoryListing(ROUNDS, BRANDS)), ['b1', 'c1', 'a1', 'c2', 'a2', 'b2']);
  // Con otro orden de las marcas, el mismo reparto en cada vuelta: primero los de foto, cada parte en el orden de las marcas.
  assert.deepEqual(ids(orderCategoryListing(ROUNDS, ['marca-c', 'marca-b', 'marca-a'])), ['c1', 'b1', 'a1', 'c2', 'b2', 'a2']);
  // Sin ninguna foto, o todas con foto, la vuelta queda en el orden de las marcas.
  const none = ROUNDS.map(product => ({ ...product, image: null }));
  assert.deepEqual(ids(orderCategoryListing(none, BRANDS)), ['a1', 'b1', 'c1', 'a2', 'b2', 'c2']);
  const all = ROUNDS.map(product => ({ ...product, image: { file: 'foto.jpg' } }));
  assert.deepEqual(ids(orderCategoryListing(all, BRANDS)), ['a1', 'b1', 'c1', 'a2', 'b2', 'c2']);
  // El catálogo, con las marcas por turnos, también.
  assert.deepEqual(ids(orderCatalog(ROUNDS, { brandIds: BRANDS, categoryIds: CATEGORIES })), ['b1', 'c1', 'a1', 'c2', 'a2', 'b2']);
  // roundRobin, con la regla dada: cada vuelta reparte, cada parte en el orden de los grupos.
  assert.deepEqual(roundRobin([['x1', 'x2'], ['y1'], ['z1', 'z2']], value => value.startsWith('z')), ['z1', 'x1', 'y1', 'z2', 'x2']);
});

test('en el catálogo, la foto va primero también en la vuelta de las categorías de una marca', () => {
  // La marca X tiene un casco sin foto y un guante con foto: en su vuelta de categorías, el guante va primero, así la
  // marca X entra al catálogo con su guante. La marca Y tiene un lente con foto.
  const list = [
    item('x-casco', 'marca-a', ['cascos'], { name: 'Casco X' }),
    item('x-guante', 'marca-a', ['guantes'], { name: 'Guante X', photo: true }),
    item('y-lente', 'marca-b', ['lentes'], { name: 'Lente Y', photo: true }),
  ];
  assert.deepEqual(ids(orderCatalog(list, { brandIds: BRANDS, categoryIds: CATEGORIES })), ['x-guante', 'y-lente', 'x-casco']);
  // Una marca sin fotos que va primero en el orden de las marcas cede su lugar de la vuelta a la que tiene foto.
  const two = [item('z-casco', 'marca-a', ['cascos'], { name: 'Casco Z' }), item('w-lente', 'marca-b', ['lentes'], { name: 'Lente W', photo: true })];
  assert.deepEqual(ids(orderCatalog(two, { brandIds: BRANDS, categoryIds: CATEGORIES })), ['w-lente', 'z-casco']);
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

// «Más productos de esta categoría»: la elección completa de la ficha, con productos sintéticos y listas esperadas
// escritas a mano. Cada listado va ya en su orden (el de la categoría); la función no lo cambia.
const thing = (id, ...categoryIds) => ({ id, categoryIds });
/** La lista de respaldo de las pruebas: dice para quién y con qué límite se pidió. */
const fallback = (product, limit) => [thing(`respaldo-${product.id}-${limit}`)];
const moreOf = (listings, product, limit = 4) => createMoreProducts(listings, fallback)(product, limit);
const near = (listings, product, limit) => {
  const result = moreOf(listings, product, limit);
  assert.equal(result.fromCategory, true, `${product.id}: debía elegir de su categoría`);
  return ids(result.items);
};

test('más productos: los cuatro que siguen al producto en el anillo de su categoría, volviendo al principio', () => {
  // Siete cascos y, en medio del listado de «cascos», un guante que también es casco (su primera categoría es otra).
  const cascos = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'].map(id => thing(id, 'cascos'));
  const gx = thing('gx', 'guantes', 'cascos');
  const listings = new Map([['cascos', [cascos[0], cascos[1], gx, ...cascos.slice(2)]], ['guantes', [thing('g1', 'guantes'), gx]]]);
  assert.deepEqual(near(listings, cascos[0]), ['c2', 'c3', 'c4', 'c5']);
  assert.deepEqual(near(listings, cascos[2]), ['c4', 'c5', 'c6', 'c7']);
  assert.deepEqual(near(listings, cascos[4]), ['c6', 'c7', 'c1', 'c2']);
  assert.deepEqual(near(listings, cascos[6]), ['c1', 'c2', 'c3', 'c4']);
  // Dos productos del anillo nunca muestran los mismos cuatro, y ninguno se muestra a sí mismo ni repite.
  const shown = cascos.map(product => near(listings, product));
  assert.equal(new Set(shown.map(list => [...list].sort().join())).size, cascos.length);
  shown.forEach((list, index) => {
    assert.ok(!list.includes(cascos[index].id), cascos[index].id);
    assert.equal(new Set(list).size, list.length, cascos[index].id);
    // El guante que también es casco no está en el anillo: con siete cascos nunca hace falta.
    assert.ok(!list.includes('gx'), cascos[index].id);
  });
  // El guante va con su primera categoría, «guantes»: nunca recibe cascos.
  assert.deepEqual(near(listings, gx), ['g1']);
  // Con otro límite.
  assert.deepEqual(near(listings, cascos[5], 2), ['c7', 'c1']);
});

test('más productos: anillos de uno a cinco, y lo que completa una lista corta va después de los del anillo', () => {
  const ring = n => ['a', 'b', 'c', 'd', 'e'].slice(0, n).map(id => thing(id, 'lentes'));
  const others = n => ['o1', 'o2', 'o3', 'o4'].slice(0, n).map(id => thing(id, 'cascos', 'lentes'));
  const only = list => new Map([['lentes', list]]);
  // Anillo de uno, sin nada más en la categoría: la lista de respaldo, con el límite pedido.
  const alone = ring(1);
  assert.deepEqual(moreOf(only(alone), alone[0]), { fromCategory: false, items: [thing('respaldo-a-4')] });
  // Anillo de uno con dos que tienen la categoría en segundo lugar.
  const withOthers = [others(2)[0], ...alone, others(2)[1]];
  assert.deepEqual(near(only(withOthers), alone[0]), ['o1', 'o2']);
  // Dos, tres, cuatro y cinco.
  const two = ring(2);
  assert.deepEqual(near(only(two), two[0]), ['b']);
  assert.deepEqual(near(only(two), two[1]), ['a']);
  const three = ring(3);
  assert.deepEqual(near(only(three), three[1]), ['c', 'a']);
  assert.deepEqual(near(only(three), three[2]), ['a', 'b']);
  const four = ring(4);
  assert.deepEqual(near(only(four), four[2]), ['d', 'a', 'b']);
  const five = ring(5);
  assert.deepEqual(near(only(five), five[3]), ['e', 'a', 'b', 'c']);
  assert.deepEqual(near(only(five), five[4]), ['a', 'b', 'c', 'd']);
  // Los que tienen la categoría en segundo lugar completan una lista corta, en el orden del listado y siempre después
  // de los del anillo, aunque en el listado vayan antes.
  assert.deepEqual(near(only([others(4)[0], two[0], others(4)[1], two[1], others(4)[2]]), two[1]), ['a', 'o1', 'o2', 'o3']);
  assert.deepEqual(near(only([...others(3), ...three]), three[1]), ['c', 'a', 'o1', 'o2']);
  assert.deepEqual(near(only([...four, ...others(2)]), four[0]), ['b', 'c', 'd', 'o1']);
  // Con un anillo de cinco no hace falta completar.
  assert.deepEqual(near(only([...others(2), ...five]), five[0]), ['b', 'c', 'd', 'e']);
});

test('más productos: nada de las otras categorías del producto; sin otros en la suya, la lista de respaldo', () => {
  // «s» tiene «soldadura» primero y «manos» después; nadie más tiene «soldadura»: no recibe guantes.
  const s = thing('s', 'soldadura', 'manos');
  const guantes = ['m1', 'm2', 'm3'].map(id => thing(id, 'manos'));
  const listings = new Map([['soldadura', [s]], ['manos', [guantes[0], s, guantes[1], guantes[2]]]]);
  assert.deepEqual(moreOf(listings, s), { fromCategory: false, items: [thing('respaldo-s-4')] });
  // Un guante sí recibe a «s», después de los guantes de su anillo.
  assert.deepEqual(near(listings, guantes[2]), ['m1', 'm2', 's']);
  // Un producto que lleva otra categoría además de la suya no recibe nada de esa otra.
  const t = thing('t', 'manos', 'soldadura');
  const mixed = new Map([['manos', [t, ...guantes]], ['soldadura', [s, t]]]);
  assert.deepEqual(near(mixed, t), ['m1', 'm2', 'm3']);
  assert.deepEqual(moreOf(mixed, s), { fromCategory: true, items: [t] });
});

test('más productos: un retirado empieza por el principio del anillo de su primera categoría pública; sin ninguna, la lista de respaldo', () => {
  const cascos = ['c1', 'c2', 'c3', 'c4', 'c5'].map(id => thing(id, 'cascos'));
  const listings = new Map([['cascos', [thing('o1', 'guantes', 'cascos'), ...cascos]]]);
  // El retirado no está en ningún listado.
  assert.deepEqual(near(listings, thing('retirado', 'cascos')), ['c1', 'c2', 'c3', 'c4']);
  assert.deepEqual(near(new Map([['cascos', [thing('o1', 'guantes', 'cascos'), cascos[0]]]]), thing('retirado', 'cascos')), ['c1', 'o1']);
  assert.deepEqual(moreOf(listings, thing('retirado')), { fromCategory: false, items: [thing('respaldo-retirado-4')] });
  // Una categoría sin listado (no es pública en el modo) es como no tener ninguna.
  assert.deepEqual(moreOf(listings, thing('otro', 'botas')), { fromCategory: false, items: [thing('respaldo-otro-4')] });
});

test('compareProducts: dos nombres que solo cambian en mayúsculas o acentos van por id; «Nube» va antes que «Ñandú»', () => {
  // Mismo nombre para la comparación: el id decide, llegue en el orden que llegue.
  const twins = [
    item('gemelo-b', 'marca-a', ['cascos'], { name: 'Arnés Ligero' }),
    item('gemelo-a', 'marca-a', ['cascos'], { name: 'arnes ligero' }),
    item('gemelo-c', 'marca-a', ['cascos'], { name: 'ARNÉS LIGERO' }),
  ];
  for (const seed of [1, 2, 3, 4]) assert.deepEqual(ids(shuffled(twins, seed).sort(compareProducts)), ['gemelo-a', 'gemelo-b', 'gemelo-c'], `barajado ${seed}`);
  assert.deepEqual(ids([...twins].reverse().sort(compareProducts)), ['gemelo-a', 'gemelo-b', 'gemelo-c']);
  // El orden del español: la ñ va después de la n (en otro idioma, «Ñandú» quedaría entre las enes).
  const spanish = [item('p-nandu', 'marca-a', ['cascos'], { name: 'Ñandú' }), item('p-nube', 'marca-a', ['cascos'], { name: 'Nube' }), item('p-oso', 'marca-a', ['cascos'], { name: 'Oso' })];
  assert.deepEqual(ids([...spanish].sort(compareProducts)), ['p-nube', 'p-nandu', 'p-oso']);
  assert.deepEqual(ids([...spanish].reverse().sort(compareProducts)), ['p-nube', 'p-nandu', 'p-oso']);
});

test('productCounts: cuántos productos de una lista tiene cada marca o cada categoría', () => {
  const list = [
    { brandId: 'alfa', categoryIds: ['manos', 'soldadura'] }, { brandId: 'beta', categoryIds: ['manos'] },
    { brandId: 'alfa', categoryIds: ['cabeza'] }, { brandId: null, categoryIds: ['manos'] },
  ];
  assert.deepEqual([...productCounts(list, product => [product.brandId])], [['alfa', 2], ['beta', 1]], 'un ejemplo sin marca no cuenta');
  assert.deepEqual([...productCounts(list, product => product.categoryIds)], [['manos', 3], ['soldadura', 1], ['cabeza', 1]]);
  assert.deepEqual([...productCounts([], product => [product.brandId])], []);
});

test('byProductCount: de la marca con más productos a la que menos; con el mismo número, por nombre; sin productos, al final', () => {
  const brands = [
    { id: 'zeta', name: 'Zeta' }, { id: 'alfa', name: 'Alfa' }, { id: 'beta', name: 'beta' }, { id: 'nada', name: 'Ñandú' },
    { id: 'omega', name: 'Omega' }, { id: 'acme', name: 'Ácme' },
  ];
  const counts = { zeta: 3, alfa: 12, beta: 3, nada: 0, omega: 0, acme: 7 };
  // Alfa 12, Ácme 7, beta y Zeta con 3 (por nombre, sin mayúsculas), y al final las dos sin productos por nombre: Ñandú
  // antes que Omega, como en español.
  assert.deepEqual(byProductCount(brands, brand => counts[brand.id]).map(brand => brand.id), ['alfa', 'acme', 'beta', 'zeta', 'nada', 'omega']);
  // Un número que no es un número cuenta como cero; la lista de entrada no cambia.
  const copy = [...brands];
  assert.deepEqual(byProductCount(brands, brand => (brand.id === 'omega' ? Number.NaN : brand.id === 'zeta' ? 1 : 0)).map(brand => brand.id), ['zeta', 'acme', 'alfa', 'beta', 'nada', 'omega']);
  assert.deepEqual(brands, copy);
  // Un empate lo decide el nombre, no el id: aquí los ids van al revés de los nombres.
  const crossed = [{ id: 'a-marca', name: 'Zafiro' }, { id: 'm-marca', name: 'Mirlo' }, { id: 'z-marca', name: 'Abeto' }];
  assert.deepEqual(byProductCount(crossed, () => 4).map(brand => brand.name), ['Abeto', 'Mirlo', 'Zafiro']);
  assert.deepEqual(byProductCount(crossed, () => 0).map(brand => brand.name), ['Abeto', 'Mirlo', 'Zafiro']);
  // El mismo nombre: decide el id.
  assert.deepEqual(byProductCount([{ id: 'b', name: 'Uno' }, { id: 'a', name: 'uno' }], () => 1).map(brand => brand.id), ['a', 'b']);
  assert.deepEqual(byProductCount([], () => 1), []);
});
