// @ts-check
// Filtros combinables del catálogo: categorías y marcas, junto con la búsqueda por texto.
// Apto para el navegador y para node:test: solo importa `routes.mjs`, `search.mjs` y `text.mjs`; no lee datos.
//
// Conceptos:
//   - una *ficha de filtro* es `parametro:id` («categoria:manos», «marca:ansell»); el navegador calcula las de cada
//     producto del índice del catálogo, separadas por espacios (`facetText`), una vez al llegar el índice;
//   - un *grupo* es un parámetro con sus opciones (`buildFacetGroups`, al compilar);
//   - los *filtros* son `{ categoria: string[], marca: string[] }` y el *estado* es `{ query, filters, page }`: `page` es
//     la página de los resultados (1 si la dirección no la dice).
//
// La dirección del catálogo es `/catalogo/?q=<texto>&categoria=<id>&categoria=<id>&marca=<id>&pagina=<n>`: primero `q`,
// luego cada `categoria`, luego cada `marca` y al final `pagina`, solo de la 2 en adelante y solo con una búsqueda o un
// filtro (sin ellos no hay resultados que paginar: el catálogo tiene sus páginas fijas, /catalogo/pagina/{n}/), con los
// parámetros repetidos (`catalogHref` la escribe y `parseCatalogState` la lee).
// Dentro de un grupo las opciones se suman (O); entre grupos, y con el texto, se restringen (Y).
//
// Ninguna función cambia sus argumentos.
/** @import { CatalogEmptySituation, CatalogFilters, CatalogItem, CatalogResult, CatalogState, FacetGroup, FacetOption, FacetParam, FacetProduct } from '../types/catalog-filters.ts' */
import { routes } from './routes.mjs';
import { displayQuery, isActiveQuery, searchMatcher, SEARCH_PARAM } from './search.mjs';
import { normalizeText } from './text.mjs';

/** Parámetro de la página de los resultados: `?…&pagina=2`, siempre el último. */
export const PAGE_PARAM = 'pagina';

/** Los parámetros de los grupos, en el orden de los grupos en la página y en la dirección. */
export const FACET_PARAMS = /** @type {readonly FacetParam[]} */ (Object.freeze(['categoria', 'marca']));

/** Títulos de los grupos. */
const GROUP_LABELS = Object.freeze({ categoria: 'Categorías', marca: 'Marcas' });
/** Un id de la dirección: minúsculas, cifras y guiones sueltos, como los de los datos. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_ID_LENGTH = 80;
const MAX_IDS_PER_PARAM = 50;

/** @param {unknown} value @returns {value is string} */
const isSlug = value => typeof value === 'string' && value.length <= MAX_ID_LENGTH && SLUG.test(value);
/** Los grupos que llegan, o ninguno si no son una lista. @param {unknown} groups @returns {readonly FacetGroup[]} */
const groupList = groups => (Array.isArray(groups) ? groups.filter(group => typeof group === 'object' && group !== null) : []);
/** Las opciones de un grupo, o ninguna si no son una lista. @param {FacetGroup | null | undefined} group @returns {readonly FacetOption[]} */
const optionList = group => (Array.isArray(group?.options) ? group.options.filter(option => typeof option?.id === 'string') : []);

/**
 * Id de un nombre visible, para una marca sin página de marca (`brandId` nulo): el nombre normalizado (`normalizeText`)
 * con cada tramo de lo que no es una letra de la «a» a la «z» o una cifra cambiado por un guion, sin guiones en los
 * extremos. «Protección de manos» → «proteccion-de-manos». Así el id siempre tiene la forma que acepta la dirección.
 * @param {unknown} label
 * @returns {string}
 */
export function facetId(label) {
  return normalizeText(label).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * Fichas de filtro de un producto: una «categoria:<id>» por categoría y una «marca:<brandId>» o, cuando no tiene página
 * de marca, «marca:<facetId(brandName)>» (nada si tampoco tiene nombre de marca).
 * @param {FacetProduct} product
 * @returns {string[]}
 */
export function productFacets(product) {
  /** @type {string[]} */
  const facets = [];
  for (const id of product?.categoryIds ?? []) {
    const facet = `categoria:${id}`;
    if (typeof id === 'string' && id && !facets.includes(facet)) facets.push(facet);
  }
  const brand = brandFacetId(product);
  if (brand) facets.push(`marca:${brand}`);
  return facets;
}

/**
 * Id de la opción de marca de un producto: su `brandId` o, sin él, el de su nombre de marca.
 * @param {FacetProduct | null | undefined} product
 * @returns {string}
 */
function brandFacetId(product) {
  if (typeof product?.brandId === 'string' && product.brandId) return product.brandId;
  return facetId(product?.brandName);
}

/**
 * Las fichas de filtro de un producto, separadas por un espacio (lo que lee `applyCatalogState`).
 * @param {FacetProduct} product
 * @returns {string}
 */
export function facetText(product) {
  return productFacets(product).join(' ');
}

/**
 * Grupos de filtros para una lista de productos (al compilar). Solo entran las opciones con al menos un producto de la
 * lista, y un grupo sin opciones se omite.
 *   - Categorías: en el orden de `categories`, con el nombre de la categoría.
 *   - Marcas: primero las de `brands`, en su orden y con su nombre; luego las marcas sin página, en el orden en que
 *     aparecen por primera vez en la lista, con el nombre de marca del producto.
 * `count` es el número de productos de la lista con esa opción.
 * @param {readonly FacetProduct[]} products
 * @param {{ categories: readonly { id: string, name: string }[], brands: readonly { id: string, name: string }[] }} sources
 * @returns {FacetGroup[]}
 */
export function buildFacetGroups(products, { categories, brands }) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const product of products) for (const facet of productFacets(product)) counts.set(facet, (counts.get(facet) ?? 0) + 1);
  const count = (/** @type {FacetParam} */ param, /** @type {string} */ id) => counts.get(`${param}:${id}`) ?? 0;

  /** @type {FacetOption[]} */
  const categoryOptions = [];
  for (const category of categories) {
    if (count('categoria', category.id) > 0) categoryOptions.push({ id: category.id, label: category.name, count: count('categoria', category.id) });
  }
  /** @type {FacetOption[]} */
  const brandOptions = [];
  const seen = new Set();
  for (const brand of brands) {
    if (seen.has(brand.id) || count('marca', brand.id) === 0) continue;
    seen.add(brand.id);
    brandOptions.push({ id: brand.id, label: brand.name, count: count('marca', brand.id) });
  }
  for (const product of products) {
    const id = brandFacetId(product);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    brandOptions.push({ id, label: String(product.brandName ?? '').trim() || id, count: count('marca', id) });
  }
  /** @type {FacetGroup[]} */
  const groups = [];
  if (categoryOptions.length) groups.push({ param: 'categoria', label: GROUP_LABELS.categoria, options: categoryOptions });
  if (brandOptions.length) groups.push({ param: 'marca', label: GROUP_LABELS.marca, options: brandOptions });
  return groups;
}

/**
 * Filtros sin nada marcado.
 * @returns {CatalogFilters}
 */
export function emptyFilters() {
  return { categoria: [], marca: [] };
}

/**
 * La página de un valor de `pagina`: un entero escrito con cifras, sin signo ni ceros delante, de 2 en adelante; 1 con
 * cualquier otra cosa («1», «0», «-3», «2.5», «02», «dos», vacío). Un número de más de un millón, por largo que sea,
 * cuenta como un millón: la página que no existe se lleva a la última al mostrar los resultados (`clampPage`).
 * @param {unknown} value
 * @returns {number}
 */
export function pageParam(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return 1;
  return value.length > 7 ? 1000000 : Math.min(Number(value), 1000000);
}

/**
 * La página que se muestra de `count` páginas: `page` llevada a 1…`count` (1 sin páginas).
 * @param {number} page
 * @param {number} count
 * @returns {number}
 */
export function clampPage(page, count) {
  const last = Math.max(1, Math.trunc(Number(count)) || 0);
  const wanted = Math.trunc(Number(page)) || 1;
  return Math.min(Math.max(1, wanted), last);
}

/**
 * Estado del catálogo leído de la dirección: `search` es el texto de `location.search` (con «?» o sin él) o un
 * `URLSearchParams`. `query` es `displayQuery` del primer `q`. De cada parámetro de `FACET_PARAMS` se toman los valores
 * que tienen forma de id (minúsculas, cifras y guiones, hasta 80 caracteres), sin repetir, en el orden de la dirección y
 * hasta 50. `page` es `pageParam` del primer `pagina`. Lo demás se ignora (un valor en mayúsculas, con espacios, con «%»
 * o con forma de código). Nunca lanza.
 * @param {unknown} search
 * @returns {CatalogState}
 */
export function parseCatalogState(search) {
  /** @type {URLSearchParams} */
  let params;
  try {
    if (search instanceof URLSearchParams) params = search;
    else params = new URLSearchParams(typeof search === 'string' ? search.replace(/^\?/, '') : '');
  } catch {
    params = new URLSearchParams();
  }
  const filters = emptyFilters();
  for (const param of FACET_PARAMS) {
    /** @type {string[]} */
    const ids = [];
    for (const value of params.getAll(param)) {
      if (ids.length >= MAX_IDS_PER_PARAM) break;
      if (isSlug(value) && !ids.includes(value)) ids.push(value);
    }
    filters[param] = ids;
  }
  return { query: displayQuery(params.get(SEARCH_PARAM) ?? ''), filters, page: pageParam(params.get(PAGE_PARAM)) };
}

/**
 * Deja en los filtros solo los ids que ofrecen los grupos, en el orden de sus opciones (el orden canónico). Un grupo
 * que no está en `groups` queda sin nada marcado. Nunca lanza: unos grupos que faltan o mal formados no ofrecen nada.
 * @param {Partial<CatalogFilters> | null | undefined} filters
 * @param {readonly FacetGroup[] | null | undefined} groups
 * @returns {CatalogFilters}
 */
export function restrictFilters(filters, groups) {
  const result = emptyFilters();
  const offered = groupList(groups);
  for (const param of FACET_PARAMS) {
    const chosen = new Set(Array.isArray(filters?.[param]) ? filters[param] : []);
    const group = offered.find(candidate => candidate.param === param);
    result[param] = optionList(group).map(option => option.id).filter(id => chosen.has(id));
  }
  return result;
}

/**
 * ¿Hay alguna opción marcada?
 * @param {Partial<CatalogFilters> | null | undefined} filters
 * @returns {boolean}
 */
export function hasActiveFilters(filters) {
  return FACET_PARAMS.some(param => Array.isArray(filters?.[param]) && filters[param].length > 0);
}

/**
 * Qué versión del estado sin resultados muestra el catálogo (sus atributos `data-empty-*-{situación}`): `'both'` con
 * una búsqueda activa (`isActiveQuery`) y opciones marcadas, `'filters'` solo con opciones marcadas y `'query'` en los
 * demás casos (solo búsqueda, o ninguna de las dos: un catálogo sin productos).
 * @param {{ query?: unknown, filters?: Partial<CatalogFilters> | null } | null | undefined} state
 * @returns {CatalogEmptySituation}
 */
export function emptySituation(state) {
  const filtered = hasActiveFilters(state?.filters);
  if (filtered) return isActiveQuery(state?.query) ? 'both' : 'filters';
  return 'query';
}

/**
 * Texto del título de un grupo con opciones marcadas: «1 seleccionada», «2 seleccionadas»; cadena vacía con 0.
 * @param {number} count
 * @returns {string}
 */
export function selectedLabel(count) {
  const total = Math.max(0, Math.trunc(Number(count)) || 0);
  if (total === 0) return '';
  return `${total} ${total === 1 ? 'seleccionada' : 'seleccionadas'}`;
}

/**
 * Dirección del catálogo para un estado: `routes.catalog` y la consulta canónica: `q` (solo si la búsqueda está activa:
 * `displayQuery`, codificado), luego cada `categoria`, luego cada `marca` y al final `pagina`, solo si hay algo antes y
 * `page` es un entero de 2 en adelante. Los ids que no tienen forma de id o que se repiten se omiten. Sin filtros ni
 * página es `routes.search(displayQuery(query))` para una búsqueda activa y `routes.catalog` para un texto que no es una
 * búsqueda («%%», «-», vacío). Siempre empieza con `/catalogo/`: nunca lleva a una página fija del catálogo.
 * @param {{ query?: unknown, filters?: Partial<CatalogFilters> | null, page?: unknown } | null | undefined} state
 * @returns {string}
 */
export function catalogHref(state) {
  /** @type {string[]} */
  const parts = [];
  if (isActiveQuery(state?.query)) parts.push(`${SEARCH_PARAM}=${encodeURIComponent(displayQuery(state?.query))}`);
  for (const param of FACET_PARAMS) {
    const values = state?.filters?.[param];
    /** @type {string[]} */
    const ids = [];
    for (const id of Array.isArray(values) ? values : []) if (isSlug(id) && !ids.includes(id)) ids.push(id);
    for (const id of ids) parts.push(`${param}=${encodeURIComponent(id)}`);
  }
  const page = Number(state?.page);
  if (parts.length && Number.isInteger(page) && page >= 2) parts.push(`${PAGE_PARAM}=${page}`);
  return parts.length ? `${routes.catalog}?${parts.join('&')}` : routes.catalog;
}

/** La ruta de una página fija del catálogo de la 2 en adelante: /catalogo/pagina/{n}/. */
const CATALOG_PAGE_PATH = new RegExp(`^${routes.catalogPage(2).replace(/2\/$/, '')}([1-9]\\d{0,6})/$`);

/**
 * A dónde vuelve «Catálogo» en la ruta de una ficha cuando el visitante llegó desde el catálogo (`document.referrer`,
 * del mismo sitio): a los resultados que veía, con su página (`catalogHref(parseCatalogState(search))`), o a la página
 * fija del catálogo de donde venía (/catalogo/pagina/{n}/). `null` si la dirección anterior no es del catálogo o no se
 * lee: el enlace se queda como se imprimió.
 * @param {unknown} pathname La ruta de la página anterior.
 * @param {unknown} search Su consulta, con «?» o vacía.
 * @returns {string | null}
 */
export function catalogReturnHref(pathname, search) {
  if (typeof pathname !== 'string') return null;
  if (pathname === routes.catalog) return catalogHref(parseCatalogState(typeof search === 'string' ? search : ''));
  const match = CATALOG_PAGE_PATH.exec(pathname);
  return match && Number(match[1]) >= 2 ? routes.catalogPage(Number(match[1])) : null;
}

/**
 * Aplica un estado a los productos del catálogo (en el navegador, sobre el índice).
 * `items`: el texto de búsqueda (`searchText`) y las fichas de filtro (`facetText`) de cada producto, en el orden del
 * catálogo.
 *   - `visible[i]`: el producto coincide con la búsqueda (`matchesSearchText`) y, en cada grupo con ids marcados, lleva
 *     al menos uno de ellos;
 *   - `count`: productos que coinciden;
 *   - `optionCounts[param][id]`: productos que coinciden con la búsqueda y con lo marcado en los OTROS grupos y llevan
 *     esa opción (lo que el visitante obtendría marcando solo esa opción en su grupo, con lo demás como está). Cada
 *     opción de `groups` tiene su número, también 0. Los dos objetos no heredan nada (un id como «constructor» que no
 *     es una opción da `undefined`, no una función).
 * Usa los filtros tal como llegan: para ignorar ids que la página no ofrece, pasa antes por `restrictFilters`.
 * La consulta se prepara una sola vez (`searchMatcher`), no por producto. Nunca lanza: unos productos o unos grupos que
 * faltan o mal formados cuentan como ninguno.
 * @param {readonly CatalogItem[] | null | undefined} items
 * @param {{ query?: unknown, filters?: Partial<CatalogFilters> | null } | null | undefined} state
 * @param {readonly FacetGroup[] | null | undefined} groups
 * @returns {CatalogResult}
 */
export function applyCatalogState(items, state, groups) {
  const selected = FACET_PARAMS.map(param => {
    const values = state?.filters?.[param];
    return { param, tokens: (Array.isArray(values) ? values : []).map(id => `${param}:${id}`) };
  });
  const matches = searchMatcher(state?.query);
  const cards = (Array.isArray(items) ? items : []).map(item => {
    const facets = new Set(String(item?.facets ?? '').split(' ').filter(Boolean));
    return {
      facets,
      query: matches(item?.search),
      // Por grupo: ¿la tarjeta cumple con lo marcado en ese grupo? (un grupo sin nada marcado no restringe)
      groups: selected.map(({ tokens }) => tokens.length === 0 || tokens.some(token => facets.has(token))),
    };
  });
  const visible = cards.map(card => card.query && card.groups.every(Boolean));

  /** @type {CatalogResult['optionCounts']} */
  const optionCounts = { categoria: Object.create(null), marca: Object.create(null) };
  for (const group of groupList(groups)) {
    const position = FACET_PARAMS.indexOf(group.param);
    if (position === -1) continue;
    const candidates = cards.filter(card => card.query && card.groups.every((ok, index) => index === position || ok));
    for (const option of optionList(group)) {
      const token = `${group.param}:${option.id}`;
      optionCounts[group.param][option.id] = candidates.filter(card => card.facets.has(token)).length;
    }
  }
  return { visible, count: visible.filter(Boolean).length, optionCounts };
}
