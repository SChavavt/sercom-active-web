// @ts-check
// Lo que imprime la tarjeta de un producto del catálogo (ProductCard.astro), calculado una sola vez y en un solo lugar:
// al compilar, con la forma pública de cada producto, y en el navegador, con la entrada del índice del catálogo
// (catalog-index.mjs), cuando la búsqueda arma la tarjeta de un resultado a partir de la plantilla que imprime
// ProductCard. Las dos tarjetas salen de los mismos campos (`cardFields`) y del mismo marcado (la plantilla es la misma
// tarjeta con todas sus partes, que llena `fillCard` de card-template.mjs): por eso son iguales nodo por nodo. La
// revisión del marcado lo comprueba en cada compilación (scripts/check-markup.mjs): R-TARJETA-01, que cada tarjeta
// compilada lleva los campos de su entrada del índice, y R-TARJETA-02, que la tarjeta que arma `fillCard` con la
// plantilla de la página es igual nodo por nodo a la compilada.
// Apto para el navegador y para node:test: sin datos ni APIs de Node o de Astro; importa `contact-core.mjs` (el mensaje
// de «Cotizar»), `photo-sizes.mjs` (los anchos y `sizes` de la foto) y `quote-list.mjs` (la variante escrita).
/** @import { CardPhoto, CardProduct } from '../types/catalog-filters.ts' */
/** @import { PhotoPlace } from './photo-sizes.mjs' */
import { absoluteUrl, productMessage, withMessage } from './contact-core.mjs';
import { photoSizes, photoWidths } from './photo-sizes.mjs';
import { onlyVariantText } from './quote-list.mjs';

/**
 * Lo que la tarjeta necesita del sitio, igual en todas: el enlace general de WhatsApp (`contactLinks.general().whatsapp`)
 * y su mensaje, cuya primera línea es la de apertura del mensaje de producto (`messages.general()`), y la dirección
 * pública del sitio (`Astro.site`), o nada mientras no la tenga. En el navegador se leen de la plantilla de la tarjeta.
 * @typedef {{ whatsapp: string, opening: string, site?: string | URL | null }} CardContext
 */

/**
 * Los atributos del <img> de una foto en `place` (ProductPhoto.astro los imprime): de un archivo de
 * src/assets/productos/, `src` (el último archivo, el más ancho), `srcset` (cada archivo con su ancho de
 * `photoWidths(place, width)`), `sizes` (`photoSizes`), el ancho y el alto del original y `alt`; de una dirección, `src`,
 * el ancho y el alto declarados y `alt`, con `url: true`. Lanza si la foto no nombra un archivo por cada ancho.
 * @param {CardPhoto} photo
 * @param {PhotoPlace} place
 * @returns {{ url: false, src: string, srcset: string, sizes: string, width: number, height: number, alt: string } | { url: true, src: string, width: number, height: number, alt: string }}
 */
export function photoAttributes(photo, place) {
  if ('url' in photo) return { url: true, src: photo.url, width: photo.width, height: photo.height, alt: photo.alt };
  const widths = photoWidths(place, photo.width);
  if (photo.files.length !== widths.length) throw new RangeError(`La foto nombra ${photo.files.length} archivos y en «${place}» lleva ${widths.length}.`);
  return {
    url: false,
    src: photo.files[photo.files.length - 1],
    srcset: photo.files.map((file, index) => `${file} ${widths[index]}w`).join(', '),
    sizes: photoSizes(place, photo.width / photo.height),
    width: photo.width,
    height: photo.height,
    alt: photo.alt,
  };
}

/**
 * Los campos de la tarjeta de un producto en una lista con barra lateral (`place`: 'card', el catálogo) o en una fila
 * de cuatro ('card-row'):
 *   - `name`, `brandName`, `code` ('' sin código: la tarjeta no imprime el separador ni el código);
 *   - `category`: el nombre de su primera categoría ('' sin categoría: no se imprime), y `plate`, su id, que elige el
 *     pictograma de la tarjeta sin foto;
 *   - `example`: lleva la etiqueta «Ejemplo»;
 *   - `sheet`: «Ver ficha», con la dirección de la ficha y su nombre completo;
 *   - `quote`: «Cotizar», el enlace de WhatsApp con el mensaje de producto (`productMessage`, con la variante escrita
 *     si tiene una sola: `onlyVariantText`) y su nombre completo; sin dirección pública del sitio el mensaje no lleva la
 *     línea «Enlace» y `pageLink` es la ruta de la ficha, que PageLinkScript agrega en el navegador;
 *   - `photo`: los atributos de su foto (`photoAttributes`) o `null`.
 * @param {CardProduct} product
 * @param {CardContext} context
 * @param {PhotoPlace} [place]
 */
export function cardFields(product, context, place = 'card') {
  const pageUrl = absoluteUrl(product.url, context.site);
  const message = productMessage(context.opening, {
    brandName: product.brandName,
    code: product.code,
    name: product.name,
    url: pageUrl,
    variant: onlyVariantText(product),
  });
  return {
    name: product.name,
    brandName: product.brandName,
    code: product.code,
    category: product.categoryNames[0] ?? '',
    plate: product.categoryIds[0] ?? '',
    example: product.isExample,
    sheet: { href: product.url, label: `Ver ficha: ${product.name}` },
    quote: { href: withMessage(context.whatsapp, message), label: `Cotizar: ${product.name}`, pageLink: pageUrl ? undefined : product.url },
    photo: product.photo ? photoAttributes(product.photo, place) : null,
  };
}

/**
 * Lo que la tarjeta toma de un producto de la forma pública (`PublicProduct`), con su foto ya resuelta (`resolvePhoto`
 * de product-photo-files.ts, al compilar): lo mismo que lleva su entrada del índice del catálogo.
 * @param {{ id: string, url: string, name: string, code: string, brandId: string | null, brandName: string, categoryIds: readonly string[], categoryNames: readonly string[], variants: readonly { code: string, label: string }[], isExample: boolean }} product
 * @param {CardPhoto | null} photo
 * @returns {CardProduct}
 */
export function cardProduct(product, photo) {
  return {
    id: product.id,
    url: product.url,
    name: product.name,
    code: product.code,
    brandId: product.brandId,
    brandName: product.brandName,
    categoryIds: [...product.categoryIds],
    categoryNames: [...product.categoryNames],
    variants: product.variants.map(variant => ({ code: variant.code, label: variant.label })),
    photo,
    isExample: product.isExample,
  };
}
