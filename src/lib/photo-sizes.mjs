// @ts-check
// Medidas de la fotografía de un producto en la tarjeta (`card`) y en la ficha (`page`): los anchos de sus archivos y
// `sizes`, el ancho que ocupa en su marco. Aritmética pura, sin datos ni APIs de Node o de Astro: la usa
// ProductPhoto.astro al compilar y puede usarla un script del navegador (si uno la importa, se agrega a
// BROWSER_MODULES de tests/build-mode.test.mjs).
//
// Archivos: cada foto se publica solo en WebP (todos los navegadores compatibles lo leen, docs/diseno.md sección 12),
// en tres anchos: 320, 640 y 1000 px. La ficha nombra los tres; la tarjeta, 320 y 640: su marco mide como máximo
// 359 px (718 a densidad 2), y una lista que no nombra el de 1000 no lo hace bajar. Un ancho mayor que el del archivo se
// cambia por el del archivo (nunca se agranda una foto), como hace astro:assets: una foto de 400 px da 320 y 400 en los
// dos lugares; una de 700, 320 y 640 en la tarjeta y 320, 640 y 700 en la ficha. Así una foto da como máximo tres
// archivos, que la tarjeta y la ficha comparten. Para compartirlos, cada archivo se pide por separado con su ancho y su
// alto, calculado con las medidas del archivo original (`photoFiles`): astro:assets nombra un archivo por su ancho, su
// alto y su formato, y con `widths` calcula el alto de cada uno con la proporción ya redondeada del `src` de ese lugar,
// que no es la misma en la tarjeta (640 px) que en la ficha (1000 px o el ancho del archivo). En una foto de 999 × 1000,
// por ejemplo, el de 320 px saldría de 321 px de alto en la tarjeta y de 320 en la ficha: dos archivos.
//
// `sizes` describe el marco, no los archivos. Sale de los marcos medidos en el navegador a 1440, 1280, 768, 390 y
// 360 px de ancho. El marco tiene proporción fija y la foto se contiene en él, así que el ancho que ocupa depende de
// la proporción de la foto (ancho / alto): se calcula para cada foto.
//   - Tarjeta: marco de 4:3 en computadora y celular, del ancho de la tarjeta (de 242 a 323 px desde 1100 px, la mitad
//     de la pantalla en celular), y de 16:10 en tableta, de casi la mitad de la pantalla (359 px a 768).
//   - Ficha: en computadora, el contenido del marco de 4:3 mide hasta 690 × 470 px (a 1440 px; 641 × 421 a 1280); en
//     tableta, la altura del marco es clamp(200px, 34vw, 300px) menos 40 de relleno (221 px a 768) y el ancho del
//     contenido es el de la pantalla menos el relleno (670 a 768). En celular el marco de una foto es de 4:3 y de todo
//     el ancho, con 20 px de relleno a los lados y 12 arriba y abajo: el contenido mide 100vw − 40 de ancho y
//     75vw − 24 de alto (350 × 268.5 a 390, 320 × 246 a 360). Una foto de proporción 1.3 o más ancha ocupa todo el
//     ancho (`calc(100vw - 40px)`); una más alta, el alto por su proporción (`calc(75·r vw - 24·r px)`). El cruce
//     está entre 1.296 (320 px) y 1.317 (699 px): con 1.3 el error es de menos del 2 %.
// Si cambian esos marcos en components.css, responsive.css o producto.css, se miden otra vez y se cambia esto.

/** Formato de los archivos de una foto. */
export const PHOTO_FORMAT = /** @type {'webp'} */ ('webp');

/** Anchos de los archivos que nombra cada lugar, de menor a mayor, para un archivo de 1000 px o más ancho. */
export const PHOTO_WIDTHS = Object.freeze({ card: Object.freeze([320, 640]), page: Object.freeze([320, 640, 1000]) });

/**
 * Anchos de los archivos que nombra el `srcset` de una foto de `fileWidth` px de ancho en `place`: los de
 * `PHOTO_WIDTHS`, con los mayores que el archivo cambiados por el ancho del archivo.
 * @param {'card' | 'page'} place
 * @param {number} fileWidth Ancho del archivo en píxeles, entero positivo.
 * @returns {number[]}
 */
export function photoWidths(place, fileWidth) {
  const list = widthsOf(place);
  if (!Number.isInteger(fileWidth) || fileWidth <= 0) throw new RangeError(`El ancho del archivo debe ser un número entero mayor que cero; se recibió «${String(fileWidth)}».`);
  return fileWidth >= list[list.length - 1] ? [...list] : [...list.filter(width => width < fileWidth), fileWidth];
}

/**
 * Los archivos que nombra el `srcset` de una foto de `fileWidth` × `fileHeight` px en `place`, de menor a mayor, cada
 * uno con lo que se pide a `getImage` de astro:assets: el formato, el ancho (`photoWidths`) y el alto que le da la
 * proporción del archivo original, redondeado (nunca menos de 1). Dependen solo de la foto y del ancho, no del lugar:
 * un ancho que nombran la tarjeta y la ficha es el mismo archivo. El `src` del <img> es el último, el más ancho.
 * @param {'card' | 'page'} place
 * @param {number} fileWidth Ancho del archivo en píxeles, entero positivo.
 * @param {number} fileHeight Alto del archivo en píxeles, entero positivo.
 * @returns {{ format: 'webp', width: number, height: number }[]}
 */
export function photoFiles(place, fileWidth, fileHeight) {
  const widths = photoWidths(place, fileWidth);
  if (!Number.isInteger(fileHeight) || fileHeight <= 0) throw new RangeError(`El alto del archivo debe ser un número entero mayor que cero; se recibió «${String(fileHeight)}».`);
  return widths.map(width => ({ format: PHOTO_FORMAT, width, height: Math.max(1, Math.round((width * fileHeight) / fileWidth)) }));
}

/**
 * @param {unknown} place
 * @returns {readonly number[]}
 */
function widthsOf(place) {
  if (place !== 'card' && place !== 'page') throw new RangeError(`El lugar de la foto es «card» o «page»; se recibió «${String(place)}».`);
  return PHOTO_WIDTHS[place];
}

/**
 * `sizes` de una foto de proporción `ratio` (ancho / alto): el ancho que ocupa contenida en su marco, en celular
 * (hasta 699 px), en tableta (hasta 1099 px) y en computadora.
 * @param {'card' | 'page'} place `card`: tarjeta de producto. `page`: ficha del producto.
 * @param {number} ratio Ancho entre alto de la foto, mayor que cero.
 * @returns {string}
 */
export function photoSizes(place, ratio) {
  widthsOf(place);
  if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio <= 0) throw new RangeError(`La proporción de la foto debe ser un número mayor que cero; se recibió «${String(ratio)}».`);
  const px = (/** @type {number} */ box, /** @type {number} */ height) => `${Math.round(Math.min(box, height * ratio))}px`;
  const vw = (/** @type {number} */ share, /** @type {number} */ frame) => `${Math.round(share * Math.min(1, ratio / frame) * 10) / 10}vw`;
  const tenths = (/** @type {number} */ value) => Math.round(value * 10) / 10;
  const phone = ratio >= 1.3 ? 'calc(100vw - 40px)' : `calc(${tenths(75 * ratio)}vw - ${tenths(24 * ratio)}px)`;
  return place === 'card'
    ? `(max-width: 699px) ${vw(50, 4 / 3)}, (max-width: 1099px) ${vw(47, 16 / 10)}, ${px(323, 242)}`
    : `(max-width: 699px) ${phone}, (max-width: 1099px) ${px(1049, 260)}, ${px(690, 470)}`;
}
