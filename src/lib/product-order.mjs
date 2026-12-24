// @ts-check
// El orden de los productos en cada listado (docs/diseno.md, «Orden de los productos»). Funciones puras, sin datos ni
// APIs de Node o de Astro: `createSiteData` (site-data-core.mjs) ordena con ellas, una vez por compilación, la lista
// pública `products` (el catálogo, la búsqueda, los destacados) y el listado de cada categoría y de cada marca, y
// prepara con `createMoreProducts` los «Más productos…» de cada ficha. `productCounts` y `byProductCount` cuentan y
// ordenan las marcas de una categoría y las categorías de una marca (CatalogNav y «Marcas en esta categoría»).
//
//   - Categoría: un producto de cada marca por turnos, las marcas en el orden de brands.json; dentro de una marca,
//     primero los que tienen foto y después los demás, cada grupo por nombre. Así la primera página muestra la variedad
//     de marcas, sea cual sea la marca que se cargó primero. En cada vuelta (un producto de cada marca), los que tienen
//     foto van antes que los que no, y entre ellos queda el orden de las marcas: una marca sin fotos no llena de
//     pictogramas el principio de cada vuelta.
//   - Marca: por categoría, en el orden de las categorías del catálogo (un producto con varias va con la primera de las
//     suyas); dentro de una categoría, primero los que tienen foto y después por nombre. Todos los cascos juntos y
//     después todos los respiradores.
//   - Catálogo: un producto de cada marca por turnos, como en una categoría, pero dentro de una marca sus productos
//     alternan entre sus categorías (en el orden del catálogo; dentro de una, foto primero y después nombre). La
//     primera página muestra todas las marcas y, de cada una, distintas clases de producto. En cada vuelta, de las
//     marcas y de las categorías de una marca, la foto va primero, como en una categoría.
//
// «Por nombre» es `localeCompare` con 'es', `numeric: true` y `sensitivity: 'base'`, y un empate lo decide el id: el
// orden nunca depende del orden de los datos. Los ejemplos de la vista previa (sin marca real) van después de los
// productos reales, en el orden en que llegan.

/**
 * Lo que el orden lee de un producto.
 * @typedef {{ id: string, name: string, brandId: string | null, categoryIds: readonly string[], image: unknown, isExample: boolean }} OrderedProduct
 */

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

/**
 * Orden dentro de un grupo: primero los productos con foto, después los demás; cada parte por nombre y, con el mismo
 * nombre, por id.
 * @param {OrderedProduct} a
 * @param {OrderedProduct} b
 */
export function compareProducts(a, b) {
  const photo = Number(!a.image) - Number(!b.image);
  if (photo !== 0) return photo;
  return collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * Uno de cada grupo por turnos, en el orden de los grupos; un grupo que se acaba deja su turno a los demás.
 * `roundRobin([[a1, a2, a3], [b1], [c1, c2]])` → `[a1, b1, c1, a2, c2, a3]`.
 * Con `first`, dentro de cada vuelta van primero los elementos para los que da `true`, y cada parte conserva el orden
 * de los grupos: `roundRobin([[a1], [b1], [c1]], x => x === 'c1')` → `[c1, a1, b1]`.
 * @template T
 * @param {readonly (readonly T[])[]} groups
 * @param {(item: T) => boolean} [first]
 * @returns {T[]}
 */
export function roundRobin(groups, first) {
  /** @type {T[]} */
  const result = [];
  const longest = Math.max(0, ...groups.map(group => group.length));
  for (let turn = 0; turn < longest; turn += 1) {
    /** @type {T[]} */
    const round = [];
    for (const group of groups) if (turn < group.length) round.push(group[turn]);
    if (first) result.push(...round.filter(item => first(item)), ...round.filter(item => !first(item)));
    else result.push(...round);
  }
  return result;
}

/**
 * Reparte `list` en grupos por la clave de cada elemento. Los grupos salen en el orden de `order`; una clave que no
 * está en `order` va después, por orden alfabético de clave, para que el resultado no dependa del orden de los datos.
 * Dentro de un grupo, los elementos conservan el orden en que llegan.
 * @template T
 * @param {readonly T[]} list
 * @param {(item: T) => string} keyOf
 * @param {readonly string[]} order
 * @returns {T[][]}
 */
export function groupInOrder(list, keyOf, order) {
  /** @type {Map<string, T[]>} */
  const groups = new Map();
  for (const item of list) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  const known = order.filter(key => groups.has(key));
  const rest = [...groups.keys()].filter(key => !order.includes(key)).sort();
  return [...new Set([...known, ...rest])].map(key => /** @type {T[]} */ (groups.get(key)));
}

/** La categoría con la que va un producto en el listado de su marca y en el catálogo: la primera de las suyas. */
const firstCategory = (/** @type {OrderedProduct} */ product) => product.categoryIds[0] ?? '';
const brandOf = (/** @type {OrderedProduct} */ product) => product.brandId ?? '';
/** ¿El producto tiene foto? En cada vuelta de un listado por turnos, los que la tienen van primero. */
const hasPhoto = (/** @type {OrderedProduct} */ product) => Boolean(product.image);
/** @template {OrderedProduct} T @param {readonly T[]} list */
const sorted = list => [...list].sort(compareProducts);
/**
 * Separa los productos reales de los ejemplos: el orden se aplica a los reales, y los ejemplos van al final, en el
 * orden en que llegan.
 * @template {OrderedProduct} T
 * @param {readonly T[]} list
 * @param {(real: T[]) => T[]} order
 */
const realFirst = (list, order) => [...order(list.filter(product => !product.isExample)), ...list.filter(product => product.isExample)];

/**
 * El listado de una categoría: recibe sus productos (en cualquier orden) y el orden de las marcas.
 * @template {OrderedProduct} T
 * @param {readonly T[]} list
 * @param {readonly string[]} brandIds
 * @returns {T[]}
 */
export function orderCategoryListing(list, brandIds) {
  return realFirst(list, real => roundRobin(groupInOrder(real, brandOf, brandIds).map(sorted), hasPhoto));
}

/**
 * El listado de una marca: recibe sus productos (en cualquier orden) y el orden de las categorías.
 * @template {OrderedProduct} T
 * @param {readonly T[]} list
 * @param {readonly string[]} categoryIds
 * @returns {T[]}
 */
export function orderBrandListing(list, categoryIds) {
  return realFirst(list, real => groupInOrder(real, firstCategory, categoryIds).flatMap(sorted));
}

/**
 * La lista pública completa (el catálogo): recibe todos los productos públicos, el orden de las marcas y el de las
 * categorías.
 * @template {OrderedProduct} T
 * @param {readonly T[]} list
 * @param {{ brandIds: readonly string[], categoryIds: readonly string[] }} order
 * @returns {T[]}
 */
export function orderCatalog(list, { brandIds, categoryIds }) {
  return realFirst(list, real => roundRobin(groupInOrder(real, brandOf, brandIds)
    .map(brand => roundRobin(groupInOrder(brand, firstCategory, categoryIds).map(sorted), hasPhoto)), hasPhoto));
}

/**
 * Cuántos productos de `list` tiene cada clave (`keysOf`: las marcas o las categorías de un producto, cada una una vez).
 * @template T
 * @param {readonly T[]} list
 * @param {(product: T) => readonly (string | null)[]} keysOf Un `null` (la marca de un ejemplo) no cuenta.
 * @returns {Map<string, number>}
 */
export function productCounts(list, keysOf) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const product of list) for (const key of keysOf(product)) if (key !== null) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

/**
 * Marcas o categorías, de la que más productos tiene (`countOf`) a la que menos; con el mismo número, por nombre (como
 * los productos: `localeCompare` con 'es') y, con el mismo nombre, por id. Las que no tienen ninguno quedan al final,
 * también por nombre. Así, las marcas que alguien busca en un listado están antes del pliegue «Ver todas las marcas».
 * Devuelve una lista nueva.
 * `byProductCount([{ id: 'a', name: 'Alfa' }, { id: 'b', name: 'Beta' }], brand => (brand.id === 'b' ? 3 : 0))` → Beta, Alfa.
 * @template {{ id: string, name: string }} T
 * @param {readonly T[]} entries
 * @param {(entry: T) => number} countOf
 * @returns {T[]}
 */
export function byProductCount(entries, countOf) {
  const counts = new Map(entries.map(entry => [entry, Math.max(0, Number(countOf(entry)) || 0)]));
  return [...entries].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)
    || collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * Los productos que siguen a `id` en `list`, en orden y volviendo al principio al llegar al final, sin el producto
 * `id`. Si `id` no está en la lista (un producto retirado), desde el principio. Se lee bajo demanda: quien toma cuatro
 * no recorre el resto.
 * `following([a, b, c, d], 'c')` → c es el tercero: `d, a, b`.
 * @template {{ id: string }} T
 * @param {readonly T[]} list
 * @param {string} id
 * @returns {Generator<T>}
 */
export function* following(list, id) {
  const start = list.findIndex(entry => entry.id === id) + 1;
  for (let step = 0; step < list.length; step += 1) {
    const entry = list[(start + step) % list.length];
    if (entry.id !== id) yield entry;
  }
}

/**
 * Hasta `limit` productos distintos (por id), sin `skipId`, tomados de las fuentes en orden: primero todo lo que da
 * la primera, después la segunda… Deja de leer en cuanto tiene `limit`.
 * @template {{ id: string }} T
 * @param {Iterable<Iterable<T>>} sources
 * @param {number} limit
 * @param {string} [skipId]
 * @returns {T[]}
 */
export function pickDistinct(sources, limit, skipId) {
  const seen = new Set(skipId === undefined ? [] : [skipId]);
  /** @type {T[]} */
  const picked = [];
  if (limit <= 0) return picked;
  for (const source of sources) {
    for (const entry of source) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      picked.push(entry);
      if (picked.length >= limit) return picked;
    }
  }
  return picked;
}

/**
 * «Más productos de esta categoría» en la ficha de un producto (src/pages/productos/[id].astro), elegidos con una sola
 * regla. Se prepara una vez por compilación con el listado de cada categoría pública (en su orden) y devuelve la
 * función que elige los de cada ficha:
 *   - la categoría de la ficha es la primera de las del producto (las públicas: la que se imprime sobre el título y en
 *     la ruta); nunca se toma un producto de sus otras categorías;
 *   - el anillo de una categoría son los productos cuya primera categoría es esa, en el orden de su listado. La ficha
 *     muestra los hasta `limit` que siguen a su producto en el anillo, volviendo al principio después del último; un
 *     producto que no está en el anillo (un retirado) empieza por el principio;
 *   - si el anillo da menos de `limit`, se completa con los productos que tienen esa categoría como otra de las suyas
 *     (no la primera), en el orden del listado: siempre después de los del anillo;
 *   - nunca el producto mismo ni un producto dos veces.
 * Si ningún otro producto tiene esa categoría (o el producto no tiene ninguna pública), `fromCategory` es `false` y la
 * lista es la de `fallback` («Más productos del catálogo»). El anillo, lo que lo completa y la posición de cada producto
 * se calculan aquí una vez: elegir los de una ficha cuesta lo que se muestra, sin recorrer el listado.
 * @template {{ id: string, categoryIds: readonly string[] }} T
 * @param {Iterable<readonly [string, readonly T[]]>} listings El listado de cada categoría pública, en su orden.
 * @param {(product: { id: string, categoryIds: readonly string[] }, limit: number) => T[]} fallback
 * @returns {(product: { id: string, categoryIds: readonly string[] }, limit: number) => { fromCategory: boolean, items: T[] }}
 */
export function createMoreProducts(listings, fallback) {
  /** @type {Map<string, { ring: T[], rest: T[], position: Map<string, number> }>} */
  const byCategory = new Map();
  for (const [categoryId, listing] of listings) {
    /** @type {T[]} */
    const ring = [];
    /** @type {T[]} */
    const rest = [];
    /** @type {Map<string, number>} */
    const position = new Map();
    for (const entry of listing) {
      if (entry.categoryIds[0] === categoryId) {
        position.set(entry.id, ring.length);
        ring.push(entry);
      } else rest.push(entry);
    }
    byCategory.set(categoryId, { ring, rest, position });
  }
  return (product, limit) => {
    const max = Math.max(0, Math.trunc(Number(limit)) || 0);
    const category = product.categoryIds.length > 0 ? byCategory.get(product.categoryIds[0]) : undefined;
    /** @type {T[]} */
    const items = [];
    if (category) {
      const { ring, rest, position } = category;
      const start = (position.get(product.id) ?? -1) + 1;
      for (let step = 0; step < ring.length && items.length < max; step += 1) {
        const entry = ring[(start + step) % ring.length];
        if (entry.id !== product.id) items.push(entry);
      }
      for (let index = 0; index < rest.length && items.length < max; index += 1) {
        if (rest[index].id !== product.id) items.push(rest[index]);
      }
    }
    return items.length > 0 ? { fromCategory: true, items } : { fromCategory: false, items: fallback(product, max) };
  };
}
