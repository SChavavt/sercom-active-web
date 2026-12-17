// @ts-check
// El índice del catálogo: un archivo, /catalogo/indice.json, con los productos públicos de la compilación en el orden
// del catálogo y solo lo que necesitan la búsqueda, los filtros y una tarjeta. Lo publica la ruta estática
// src/pages/catalogo/indice.json.ts (al compilar, con `buildCatalogIndex` sobre la proyección pública: lo que reciben
// las páginas, nunca los registros) y lo lee el script de la búsqueda del catálogo (CatalogSearch.astro, con
// `parseCatalogIndex`) la primera vez que el visitante busca o filtra. La revisión del marcado (scripts/check-markup.mjs,
// R-TARJETA-01) lo lee también: cada tarjeta compilada del catálogo es la que da su entrada.
// Apto para el navegador y para node:test: sin datos ni APIs de Node o de Astro; importa `catalog-filters.mjs` (el id de
// la opción de marca), `photo-sizes.mjs` (los anchos de los archivos de una foto) y `routes.mjs` (la dirección de una
// ficha). La dirección del índice no se escribe aquí (un módulo del navegador no nombra archivos .json: lo revisa
// tests/build-mode.test.mjs): la da el nombre de la ruta estática y la página la pasa al script en un atributo.
//
// Forma (versión 1), en JSON, sin espacios:
//
//   {
//     "version": 1,
//     "brands": [[id, nombre], …],          las marcas, cada una una vez: el id de su opción de filtro (`brandId`, o
//                                           `facetId(brandName)` para una marca sin página, como los ejemplos) y su nombre
//     "categories": [[id, nombre], …],      las categorías, cada una una vez, en el orden en que aparecen por primera vez
//     "products": [                         en el orden del catálogo
//       [id, nombre, código, marca, [categoría, …], foto, [código, etiqueta, código, etiqueta, …]]
//       [… , 1]                             con un octavo elemento, 1, solo un ejemplo de la vista previa
//     ]
//   }
//
//   - marca: la posición de la marca en `brands`; categorías: sus posiciones en `categories`, en el orden del producto
//     (la primera es la que se imprime en la tarjeta y la de su pictograma);
//   - código: '' para un producto sin código propio;
//   - foto: 0 sin foto; [ancho, alto, alt, [archivo, …]] para una foto de src/assets/productos/ (un archivo por ancho de
//     `photoWidths('card', ancho)`, de menor a mayor: el último es el `src`); [ancho, alto, alt, "https://…"] para una
//     foto por dirección. Ancho y alto son los del original;
//   - variantes: de cada una solo su código ('' sin código propio) y su etiqueta, en pares, en su orden.
//
// No va en el índice lo que el navegador calcula con una función pura que ya tiene: el texto de búsqueda (`searchText`),
// la dirección de la ficha (`routes.product`), `sizes` y `srcset` (photo-sizes.mjs) ni el mensaje de «Cotizar»
// (`cardFields` de product-card.mjs). Las llaves que el escáner prohíbe en la salida (sourceUrl, approval…) no pueden
// estar: el índice se arma con la lista de arriba y nada más.
//
// `parseCatalogIndex` es estricto: un índice que no entiende entero (otra versión, una clave de más, una tabla que falta,
// un campo de otro tipo, una posición fuera de su tabla, un id repetido o una foto cuya dirección no es una ruta de este
// sitio que empieza con una sola «/» ni una dirección https:) es una falla, nunca una lista más corta. Con el número de
// productos que dice la página (`count`, de `data-catalog-total`), también uno vacío o con otro número, que estaría bien
// formado (un archivo recortado, o el de otra compilación). Lo que devuelve
// es la forma de la tarjeta (`CardProduct`): una marca sin página (los ejemplos de la vista previa) vuelve con el id de
// su opción de filtro como `brandId`, que es lo que la búsqueda y los filtros leen de ella.
/** @import { CardPhoto, CardProduct } from '../types/catalog-filters.ts' */
import { facetId } from './catalog-filters.mjs';
import { photoWidths } from './photo-sizes.mjs';
import { routes } from './routes.mjs';

/** Versión de la forma del índice: cambia cuando cambia la forma, y el navegador rechaza cualquier otra. */
export const CATALOG_INDEX_VERSION = 1;

/** Las claves del índice, todas obligatorias y ninguna más. */
const INDEX_KEYS = ['version', 'brands', 'categories', 'products'];

/** Un id de producto, de marca o de categoría: minúsculas, cifras y guiones sueltos, como los de los datos. */
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Una ruta de este sitio: una sola «/» al principio, sin espacios ni comas (irían mal en un `srcset`). */
const SITE_PATH = /^\/(?![/\\])[^\s,\\]*$/;

/**
 * El índice de unos productos públicos, en su orden. Cada producto lleva su foto ya resuelta (`photo`: los archivos
 * que nombra su tarjeta, o su dirección) porque los nombres de los archivos los da la compilación.
 * @param {readonly CardProduct[]} products
 * @returns {{ version: number, brands: [string, string][], categories: [string, string][], products: unknown[][] }}
 */
export function buildCatalogIndex(products) {
  /** @type {[string, string][]} */
  const brands = [];
  /** @type {[string, string][]} */
  const categories = [];
  /** @type {Map<string, number>} */
  const brandAt = new Map();
  /** @type {Map<string, number>} */
  const categoryAt = new Map();
  /** La posición de una fila en su tabla, agregándola si es nueva. Una misma id con otro nombre es otra fila. */
  const position = (/** @type {[string, string][]} */ table, /** @type {Map<string, number>} */ at, /** @type {string} */ id, /** @type {string} */ name) => {
    const key = `${id}\n${name}`;
    if (!at.has(key)) {
      at.set(key, table.length);
      table.push([id, name]);
    }
    return /** @type {number} */ (at.get(key));
  };
  const rows = products.map(product => {
    const brand = position(brands, brandAt, product.brandId || facetId(product.brandName), product.brandName);
    const cats = product.categoryIds.map((id, index) => position(categories, categoryAt, id, product.categoryNames[index] ?? ''));
    const photo = product.photo === null ? 0
      : 'url' in product.photo ? [product.photo.width, product.photo.height, product.photo.alt, product.photo.url]
        : [product.photo.width, product.photo.height, product.photo.alt, [...product.photo.files]];
    const variants = product.variants.flatMap(variant => [variant.code, variant.label]);
    const row = [product.id, product.name, product.code, brand, cats, photo, variants];
    if (product.isExample) row.push(1);
    return row;
  });
  return { version: CATALOG_INDEX_VERSION, brands, categories, products: rows };
}

/** @param {unknown} value @returns {value is string} */
const isText = value => typeof value === 'string';
/** @param {unknown} value @returns {value is number} */
const isPositiveInteger = value => Number.isInteger(value) && /** @type {number} */ (value) > 0;
/** Una posición válida de una tabla de `length` filas. @param {unknown} value @param {number} length */
const isPosition = (value, length) => Number.isInteger(value) && /** @type {number} */ (value) >= 0 && /** @type {number} */ (value) < length;

/**
 * ¿Es una dirección https: que el navegador lee como tal, sin espacios?
 * @param {string} value
 */
function isHttps(value) {
  if (!value.startsWith('https://') || /\s/.test(value)) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Una tabla de [id, nombre]: una lista de pares de texto con un id que tiene forma de id y un nombre que no está vacío.
 * @param {unknown} value
 * @returns {[string, string][] | null}
 */
function table(value) {
  if (!Array.isArray(value)) return null;
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== 2 || !isText(row[0]) || !ID.test(row[0]) || !isText(row[1]) || row[1].trim() === '') return null;
  }
  return /** @type {[string, string][]} */ (value);
}

/**
 * La foto de una entrada: 0 (sin foto), [ancho, alto, alt, [archivo, …]] o [ancho, alto, alt, "https://…"].
 * @param {unknown} value
 * @returns {CardPhoto | null | undefined} `undefined` si no tiene una de esas formas.
 */
function photoOf(value) {
  if (value === 0) return null;
  if (!Array.isArray(value) || value.length !== 4) return undefined;
  const [width, height, alt, source] = value;
  if (!isPositiveInteger(width) || !isPositiveInteger(height) || !isText(alt) || alt.trim() === '') return undefined;
  if (isText(source)) return isHttps(source) ? { width, height, alt, url: source } : undefined;
  if (!Array.isArray(source) || source.length !== photoWidths('card', width).length) return undefined;
  if (!source.every(file => isText(file) && SITE_PATH.test(file))) return undefined;
  return { width, height, alt, files: [...source] };
}

/**
 * Lee el texto del índice. Devuelve `{ ok: true, products }` con cada producto en la forma de una tarjeta
 * (`CardProduct`, con su dirección y su id de marca) o `{ ok: false, reason }` si el índice no se entiende entero. Nunca
 * lanza.
 * Con `count`, el número de productos públicos que la página compilada dice que tiene el catálogo
 * (`data-catalog-total`): un índice con otro número, o sin productos, es una falla (uno recortado o vacío se leería
 * bien formado y daría resultados de menos). Sin `count` no se compara el número (la revisión del marcado lo compara
 * con las páginas, R-TARJETA-01).
 * @param {unknown} text
 * @param {{ count?: number }} [options]
 * @returns {{ ok: true, products: CardProduct[] } | { ok: false, reason: string }}
 */
export function parseCatalogIndex(text, options = {}) {
  const { count } = options;
  if (count !== undefined && !(Number.isInteger(count) && count >= 0)) return { ok: false, reason: `la página no dice cuántos productos tiene el catálogo (${String(count)})` };
  /** @type {unknown} */
  let data;
  try {
    data = JSON.parse(String(text));
  } catch {
    return { ok: false, reason: 'no es JSON' };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { ok: false, reason: 'no es un objeto' };
  const index = /** @type {Record<string, unknown>} */ (data);
  if (index.version !== CATALOG_INDEX_VERSION) return { ok: false, reason: `versión ${JSON.stringify(index.version)}; se lee la ${CATALOG_INDEX_VERSION}` };
  const unknown = Object.keys(index).filter(key => !INDEX_KEYS.includes(key));
  if (unknown.length) return { ok: false, reason: `lleva claves que esta versión no conoce: ${unknown.join(', ')}` };
  const brands = table(index.brands);
  if (!brands) return { ok: false, reason: 'la tabla de marcas falta o no es una lista de [id, nombre]' };
  const categories = table(index.categories);
  if (!categories) return { ok: false, reason: 'la tabla de categorías falta o no es una lista de [id, nombre]' };
  if (!Array.isArray(index.products)) return { ok: false, reason: 'la lista de productos falta' };
  /** @type {CardProduct[]} */
  const products = [];
  const seen = new Set();
  for (const [at, row] of index.products.entries()) {
    const fail = (/** @type {string} */ what) => ({ ok: /** @type {const} */ (false), reason: `producto ${at + 1}: ${what}` });
    if (!Array.isArray(row) || (row.length !== 7 && row.length !== 8)) return fail('no es una lista de 7 u 8 campos');
    const [id, name, code, brand, cats, photoValue, variants, example] = row;
    if (!isText(id) || !ID.test(id)) return fail('el id no tiene forma de id');
    if (seen.has(id)) return fail(`el id «${id}» se repite`);
    seen.add(id);
    if (!isText(name) || name.trim() === '') return fail('sin nombre');
    if (!isText(code)) return fail('el código no es texto');
    if (!isPosition(brand, brands.length)) return fail('la marca no es una posición de la tabla de marcas');
    if (!Array.isArray(cats) || !cats.every(position => isPosition(position, categories.length)) || new Set(cats).size !== cats.length) return fail('las categorías no son posiciones distintas de la tabla de categorías');
    const photo = photoOf(photoValue);
    if (photo === undefined) return fail('la foto no tiene una forma que se lea');
    if (!Array.isArray(variants) || variants.length % 2 !== 0 || !variants.every(isText)) return fail('las variantes no son pares de código y etiqueta');
    if (row.length === 8 && example !== 1) return fail('el octavo campo solo puede ser 1 (un ejemplo)');
    /** @type {{ code: string, label: string }[]} */
    const pairs = [];
    for (let i = 0; i < variants.length; i += 2) pairs.push({ code: variants[i], label: variants[i + 1] });
    const [brandId, brandName] = brands[/** @type {number} */ (brand)];
    products.push({
      id,
      url: routes.product(id),
      name,
      code,
      brandId,
      brandName,
      categoryIds: cats.map(position => categories[position][0]),
      categoryNames: cats.map(position => categories[position][1]),
      variants: pairs,
      photo,
      isExample: row.length === 8,
    });
  }
  if (count !== undefined) {
    if (products.length === 0) return { ok: false, reason: 'no lleva ningún producto' };
    if (products.length !== count) return { ok: false, reason: `lleva ${products.length} productos y la página tiene ${count}` };
  }
  return { ok: true, products };
}
