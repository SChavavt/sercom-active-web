// @ts-check
// `sizes` de la fotografía de un producto: el ancho que ocupa en su marco, en la tarjeta (`card`) y en la ficha
// (`page`). Aritmética pura, sin datos ni APIs de Node o de Astro: la usa ProductPhoto.astro al compilar y puede
// usarla un script del navegador (si uno la importa, se agrega a BROWSER_MODULES de tests/build-mode.test.mjs).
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

/**
 * `sizes` de una foto de proporción `ratio` (ancho / alto): el ancho que ocupa contenida en su marco, en celular
 * (hasta 699 px), en tableta (hasta 1099 px) y en computadora.
 * @param {'card' | 'page'} place `card`: tarjeta de producto. `page`: ficha del producto.
 * @param {number} ratio Ancho entre alto de la foto, mayor que cero.
 * @returns {string}
 */
export function photoSizes(place, ratio) {
  if (place !== 'card' && place !== 'page') throw new RangeError(`El lugar de la foto es «card» o «page»; se recibió «${String(place)}».`);
  if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio <= 0) throw new RangeError(`La proporción de la foto debe ser un número mayor que cero; se recibió «${String(ratio)}».`);
  const px = (/** @type {number} */ box, /** @type {number} */ height) => `${Math.round(Math.min(box, height * ratio))}px`;
  const vw = (/** @type {number} */ share, /** @type {number} */ frame) => `${Math.round(share * Math.min(1, ratio / frame) * 10) / 10}vw`;
  const tenths = (/** @type {number} */ value) => Math.round(value * 10) / 10;
  const phone = ratio >= 1.3 ? 'calc(100vw - 40px)' : `calc(${tenths(75 * ratio)}vw - ${tenths(24 * ratio)}px)`;
  return place === 'card'
    ? `(max-width: 699px) ${vw(50, 4 / 3)}, (max-width: 1099px) ${vw(47, 16 / 10)}, ${px(323, 242)}`
    : `(max-width: 699px) ${phone}, (max-width: 1099px) ${px(1049, 260)}, ${px(690, 470)}`;
}
