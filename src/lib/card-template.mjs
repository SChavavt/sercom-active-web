// @ts-check
// La tarjeta de un resultado del catálogo armada con la plantilla: el único código que llena la tarjeta modelo que
// imprime CatalogTemplates (ProductCard con `template`) con los campos de un producto (`cardFields`, product-card.mjs).
// Lo usan dos lectores del mismo marcado, cada uno con su árbol:
//   - el script de la búsqueda del catálogo (CatalogSearch.astro), con el DOM del navegador, para cada resultado;
//   - la revisión del marcado (scripts/check-markup.mjs, R-TARJETA-02), con su propio árbol de la página compilada:
//     arma la tarjeta de cada entrada del índice de cada página del catálogo y la compara nodo por nodo (nombres,
//     atributos y sus valores, texto) con la tarjeta compilada de la misma posición. Así una plantilla o un componente
//     que se separan (un atributo que solo lleva una de las dos, otro «Cotizar» en la plantilla) fallan en CI, que no
//     tiene navegador.
// El árbol se maneja solo con una interfaz chica (`CardDom`): leer, poner y quitar un atributo, poner un texto, quitar,
// agregar y clonar un nodo, y juntar los textos vecinos. Nunca escribe HTML: los textos van como texto y los atributos
// por nombre, de una lista fija.
// También la caché de las tarjetas ya armadas (`trimCards`): las de pantalla y, como mucho, `CARD_CACHE_SPARE` más.
// Apto para el navegador y para node:test: sin datos ni APIs de Node, de Astro o del DOM; importa `contact-core.mjs`
// (la primera línea del mensaje de «Cotizar», leída del enlace general de la plantilla).
/** @import { cardFields } from './product-card.mjs' */
import { messageOf } from './contact-core.mjs';

/**
 * Lo que este módulo hace con un árbol. `N` es un nodo del árbol (un elemento del DOM, o uno del árbol de la revisión).
 *   - `elements(node)`: los elementos que hay dentro de `node`, en el orden del documento (de un <template>, los de su
 *     contenido);
 *   - `getAttribute`, `setAttribute`, `removeAttribute`: un atributo por su nombre (`getAttribute` da `null` si no está);
 *   - `setText(node, text)`: el contenido de `node` pasa a ser ese texto;
 *   - `replaceChildren(node, parts)`, `prepend(node, text)`, `append(node, child)`, `remove(node)`;
 *   - `clone(node)`: una copia profunda;
 *   - `normalize(node)`: junta los textos vecinos y quita los vacíos, en todo el árbol de `node` (lo que hace el DOM).
 * @template N
 * @typedef {{
 *   elements: (node: N) => N[],
 *   getAttribute: (node: N, name: string) => string | null,
 *   setAttribute: (node: N, name: string, value: string) => void,
 *   removeAttribute: (node: N, name: string) => void,
 *   setText: (node: N, text: string) => void,
 *   replaceChildren: (node: N, parts: (N | string)[]) => void,
 *   prepend: (node: N, text: string) => void,
 *   append: (node: N, child: N) => void,
 *   remove: (node: N) => void,
 *   clone: (node: N) => N,
 *   normalize: (node: N) => void,
 * }} CardDom
 */

/**
 * La plantilla leída: la tarjeta modelo (el renglón `li.catalog-grid__item`), el pictograma de cada categoría
 * (`[data-plate]`, el de un producto sin categoría con id '') y lo que la tarjeta necesita del sitio (`CardContext` de
 * product-card.mjs): el enlace general de WhatsApp, que es el «Cotizar» de la tarjeta modelo, la primera línea de su
 * mensaje y la dirección pública del sitio (`data-site` de la plantilla, o nada).
 * @template N
 * @typedef {{ card: N, plates: Map<string, N>, context: { whatsapp: string, opening: string, site: string | null } }} CardTemplate
 */

/** ¿Lleva el nodo la clase `name`? @template N @param {CardDom<N>} dom @param {N} node @param {string} name */
const hasClass = (dom, node, name) => (dom.getAttribute(node, 'class') ?? '').split(/\s+/).includes(name);
/** El primer elemento dentro de `node` con la clase `name`, o `null`. @template N @param {CardDom<N>} dom @param {N} node @param {string} name */
const first = (dom, node, name) => dom.elements(node).find(element => hasClass(dom, element, name)) ?? null;

/**
 * Lee la plantilla de los resultados (el <template data-catalog-templates> de CatalogTemplates). `null` si no lleva la
 * tarjeta modelo.
 * @template N
 * @param {CardDom<N>} dom
 * @param {N} template
 * @returns {CardTemplate<N> | null}
 */
export function readCardTemplate(dom, template) {
  const card = first(dom, template, 'catalog-grid__item');
  if (!card) return null;
  /** @type {Map<string, N>} */
  const plates = new Map();
  for (const element of dom.elements(template)) {
    const id = dom.getAttribute(element, 'data-plate');
    const icon = id === null ? undefined : dom.elements(element)[0];
    if (id !== null && icon !== undefined && !plates.has(id)) plates.set(id, icon);
  }
  const quote = first(dom, card, 'product__action--quote');
  const whatsapp = (quote && dom.getAttribute(quote, 'href')) ?? '';
  return { card, plates, context: { whatsapp, opening: messageOf(whatsapp).split('\n')[0] ?? '', site: dom.getAttribute(template, 'data-site') || null } };
}

/**
 * La tarjeta de un producto: una copia de la tarjeta modelo llena con sus campos (`cardFields` con el contexto de la
 * plantilla) y sin las partes que el producto no lleva: la etiqueta «Ejemplo», la foto o el recuadro del pictograma (con
 * el pictograma de su primera categoría, copiado de la plantilla), la categoría, el código y su separador. Los espacios
 * que dejan las partes quitadas se juntan (`normalize`), como en la tarjeta compilada. «Cotizar» queda como en la
 * tarjeta compilada, con `data-page-link` si el sitio no tiene dirección pública: el navegador lo completa después.
 * @template N
 * @param {CardDom<N>} dom
 * @param {CardTemplate<N>} template
 * @param {ReturnType<typeof cardFields>} fields
 * @returns {N}
 */
export function fillCard(dom, template, fields) {
  const item = dom.clone(template.card);
  /** @param {string} name */
  const find = name => first(dom, item, name);
  /** @param {N | null} element @param {Record<string, string | number | undefined>} values */
  const set = (element, values) => {
    if (!element) return;
    for (const [name, value] of Object.entries(values)) {
      if (value === undefined) dom.removeAttribute(element, name);
      else dom.setAttribute(element, name, String(value));
    }
  };
  const media = find('product__media');
  if (!fields.example && media) {
    const tag = first(dom, media, 'tag');
    if (tag) dom.remove(tag);
  }
  const img = find('product__img');
  const plate = find('product__plate');
  if (fields.photo) {
    if (plate) dom.remove(plate);
    if (media) dom.setAttribute(media, 'class', `${dom.getAttribute(media, 'class') ?? ''} product__media--photo`.trim());
    const photo = fields.photo;
    if (photo.url) set(img, { src: photo.src, alt: photo.alt, width: photo.width, height: photo.height, referrerpolicy: 'no-referrer' });
    else set(img, { src: photo.src, srcset: photo.srcset, alt: photo.alt, sizes: photo.sizes, width: photo.width, height: photo.height });
  } else {
    if (img) dom.remove(img);
    const icon = template.plates.get(fields.plate) ?? template.plates.get('');
    if (icon && plate) dom.append(plate, dom.clone(icon));
  }
  const category = find('product__cat');
  if (category) {
    if (fields.category) dom.setText(category, fields.category);
    else dom.remove(category);
  }
  const name = find('product__name');
  if (name) dom.setText(name, fields.name);
  const meta = find('product__meta');
  if (meta) {
    if (fields.code) {
      const code = first(dom, meta, 't-code');
      if (code) dom.setText(code, fields.code);
      if (fields.brandName) dom.prepend(meta, fields.brandName);
    } else {
      dom.replaceChildren(meta, fields.brandName ? [fields.brandName] : []);
    }
  }
  set(find('product__action--sheet'), { href: fields.sheet.href, 'aria-label': fields.sheet.label });
  set(find('product__action--quote'), { href: fields.quote.href, 'aria-label': fields.quote.label, 'data-page-link': fields.quote.pageLink });
  for (const action of dom.elements(item).filter(element => hasClass(dom, element, 'product__action'))) {
    for (const hidden of dom.elements(action).filter(element => hasClass(dom, element, 'vh'))) dom.setText(hidden, `: ${fields.name}`);
  }
  dom.normalize(item);
  return item;
}

/**
 * Cuántas tarjetas armadas que no están en pantalla guarda la búsqueda: dos páginas de resultados. Volver a una
 * búsqueda reciente no vuelve a armar ni a pedir las fotos de sus tarjetas; 50 búsquedas distintas no hacen crecer el
 * documento sin límite.
 */
export const CARD_CACHE_SPARE = 96;

/**
 * Recorta la caché de tarjetas armadas (un Map por id, en orden de uso: la usada más recientemente, al final). Las de
 * `shown` (las que están en pantalla) pasan al final y se quedan; de las demás se quitan las más viejas hasta que no
 * queden más de `spare`. Una clave de `shown` que no está en la caché no cuenta.
 * @template K, V
 * @param {Map<K, V>} cache
 * @param {readonly K[]} shown
 * @param {number} spare
 */
export function trimCards(cache, shown, spare) {
  const kept = new Set();
  for (const key of shown) {
    if (!cache.has(key) || kept.has(key)) continue;
    const value = /** @type {V} */ (cache.get(key));
    cache.delete(key);
    cache.set(key, value);
    kept.add(key);
  }
  const limit = kept.size + Math.max(0, spare);
  for (const key of cache.keys()) {
    if (cache.size <= limit) break;
    if (!kept.has(key)) cache.delete(key);
  }
}
