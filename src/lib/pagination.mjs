// @ts-check
// Páginas de un listado: cuántas necesita, qué productos lleva cada una, qué dice su línea («productos 49 a 96 de
// 512») y qué números muestra el paginador. Aritmética pura, sin datos, sin importaciones y sin APIs de Node o de
// Astro: la usan al compilar las páginas de categoría y de marca (y su paginador, Pager.astro), el escáner
// (R-RULE-14) y el verificador de marcado, y puede llegar a un script del navegador (entonces se agrega a
// BROWSER_MODULES de tests/build-mode.test.mjs).
//
// Las direcciones de las páginas no están aquí: las escribe `routes` (routes.categoryPage, routes.brandPage).
//
// Uso:
//   pageCount(97)              → 3          (48 + 48 + 1)
//   pageSlice(lista, 2)        → lista.slice(48, 96)
//   pageRange(2, 512)          → { first: 49, last: 96 }
//   pagerItems(11, 38)         → [1, 'gap', 9, 10, 11, 12, 13, 'gap', 38]
//   formatCount(1854)          → '1,854'

/** Productos por página: 12 filas de 4, 16 de 3 o 24 de 2. */
export const PAGE_SIZE = 48;

/** Con este número de páginas o menos, el paginador muestra todos los números. */
export const PAGER_ALL_UP_TO = 7;

/** Números a cada lado de la página actual que el paginador muestra cuando no caben todos. */
export const PAGER_NEIGHBOURS = 2;

/** Un entero de 0 en adelante (lo demás cuenta como 0). */
const whole = (/** @type {unknown} */ value) => Math.max(0, Math.trunc(Number(value)) || 0);

/**
 * Páginas que necesita un listado de `total` productos: al menos una (un listado vacío es una página, la de su
 * estado vacío).
 * @param {number} total
 * @param {number} [size]
 */
export function pageCount(total, size = PAGE_SIZE) {
  return Math.max(1, Math.ceil(whole(total) / Math.max(1, whole(size))));
}

/**
 * Los productos de la página `page` (desde 1) de `list`; lista vacía fuera de las páginas que existen.
 * @template T
 * @param {readonly T[]} list
 * @param {number} page
 * @param {number} [size]
 * @returns {T[]}
 */
export function pageSlice(list, page, size = PAGE_SIZE) {
  const step = Math.max(1, whole(size));
  const number = Math.trunc(Number(page));
  if (!Number.isInteger(number) || number < 1) return [];
  return list.slice((number - 1) * step, number * step);
}

/**
 * Posiciones (desde 1) del primer y del último producto de la página `page` en un listado de `total`: la página 2
 * de 512 va de 49 a 96. Fuera de las páginas que existen, `null`.
 * @param {number} page
 * @param {number} total
 * @param {number} [size]
 * @returns {{ first: number, last: number } | null}
 */
export function pageRange(page, total, size = PAGE_SIZE) {
  const step = Math.max(1, whole(size));
  const count = whole(total);
  const number = Math.trunc(Number(page));
  if (!Number.isInteger(number) || number < 1 || count === 0 || number > pageCount(count, step)) return null;
  return { first: (number - 1) * step + 1, last: Math.min(number * step, count) };
}

/**
 * Lo que muestra el paginador, en orden: números de página y `'gap'` donde se saltan números («…»). Con
 * `PAGER_ALL_UP_TO` páginas o menos, todas; con más, la primera, la última, la actual y `PAGER_NEIGHBOURS` a cada
 * lado de ella. Con una sola página, nada: un listado que cabe en una página no lleva paginador.
 * @param {number} current Página actual, de 1 a `count`.
 * @param {number} count Número de páginas.
 * @returns {(number | 'gap')[]}
 */
export function pagerItems(current, count) {
  const total = whole(count);
  if (total <= 1) return [];
  const all = Array.from({ length: total }, (_, index) => index + 1);
  if (total <= PAGER_ALL_UP_TO) return all;
  const page = Math.min(Math.max(1, Math.trunc(Number(current)) || 1), total);
  const shown = all.filter(number => number === 1 || number === total || Math.abs(number - page) <= PAGER_NEIGHBOURS);
  /** @type {(number | 'gap')[]} */
  const items = [];
  shown.forEach((number, index) => {
    if (index > 0 && number - shown[index - 1] > 1) items.push('gap');
    items.push(number);
  });
  return items;
}

/**
 * Un número para una frase del paginador: con coma de miles desde 1,000 («512», «1,854», «12,000»).
 * @param {number} value
 * @returns {string}
 */
export function formatCount(value) {
  return String(whole(value)).replace(/\B(?=(?:\d{3})+$)/g, ',');
}

/**
 * La frase del paginador: «Página 2 de 11 · productos 49 a 96 de 512». La última página dice hasta dónde llega
 * («productos 481 a 512 de 512»); una página de un solo producto, «producto 97 de 97».
 * @param {number} page
 * @param {number} total Productos del listado.
 * @param {number} [size]
 */
export function pagerSentence(page, total, size = PAGE_SIZE) {
  const range = pageRange(page, total, size);
  const count = pageCount(total, size);
  if (!range) return '';
  const products = range.first === range.last
    ? `producto ${formatCount(range.first)} de ${formatCount(total)}`
    : `productos ${formatCount(range.first)} a ${formatCount(range.last)} de ${formatCount(total)}`;
  return `Página ${formatCount(page)} de ${formatCount(count)} · ${products}`;
}
