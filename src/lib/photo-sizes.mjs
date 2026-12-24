// @ts-check
// Medidas de la fotografía de un producto en sus tres lugares: la tarjeta de una lista con barra lateral (`card`: el
// catálogo, una categoría, una marca), la tarjeta de una fila de cuatro sobre toda la lámina (`card-row`: la portada y
// «Más productos…» de la ficha) y la ficha (`page`). Da los anchos de sus archivos y `sizes`, el ancho que ocupa la foto
// en su marco. Aritmética pura, sin datos ni APIs de Node o de Astro: la usa ProductPhoto.astro al compilar y, en el
// navegador, product-card.mjs y catalog-index.mjs, con los que la búsqueda arma la tarjeta de cada resultado: está en
// BROWSER_MODULES de tests/build-mode.test.mjs.
//
// Archivos: cada foto se publica solo en WebP (todos los navegadores compatibles lo leen, docs/diseno.md sección 12),
// en tres anchos: 320, 640 y 1000 px. La ficha nombra los tres; las dos tarjetas, 320 y 640: una lista que no nombra el
// de 1000 no lo hace bajar. Un ancho mayor que el del archivo se cambia por el del archivo (nunca se agranda una foto),
// como hace astro:assets: una foto de 400 px da 320 y 400 en los tres lugares; una de 700, 320 y 640 en las tarjetas y
// 320, 640 y 700 en la ficha. Así una foto da como máximo tres archivos, que las tarjetas y la ficha comparten. Para
// compartirlos, cada archivo se pide por separado con su ancho y su alto, calculado con las medidas del archivo original
// (`photoFiles`): astro:assets nombra un archivo por su ancho, su alto y su formato, y con `widths` calcula el alto de
// cada uno con la proporción ya redondeada del `src` de ese lugar, que no es la misma en la tarjeta (640 px) que en la
// ficha (1000 px o el ancho del archivo). En una foto de 999 × 1000, por ejemplo, el de 320 px saldría de 321 px de alto
// en la tarjeta y de 320 en la ficha: dos archivos.
//
// `sizes` dice el ancho que ocupa la foto, no el de los archivos: el navegador baja el más angosto de la lista que cubre
// ese ancho por la densidad de la pantalla. Si `sizes` dice más de lo que la foto ocupa, baja un archivo más grande de lo
// necesario; si dice menos, puede bajar uno más chico y agrandarlo. Por eso `sizes` sigue a la caja de la foto (el <img>
// menos su relleno) rango por rango (`PHOTO_BOXES`). Las cajas, medidas en Chromium en cada ancho de ventana de 320 a
// 1920 px, de 20 en 20 y a los dos lados de cada frontera, sin barra de desplazamiento y con una de 15 y de 17 px,
// coinciden con estas fórmulas (que salen de components.css, layout.css, responsive.css, pages/catalogo.css y
// pages/producto.css) con menos de 0.02 px de diferencia; L es el ancho de la página (la ventana menos su barra) y V el
// de la ventana:
//   Tarjeta (las dos, hasta 1099 px: dos por fila en listas y filas):
//     hasta 437:     0.5L − 44 de ancho (116 a 320, 174.5 a 437) y 127 de alto: en celular el marco de la tarjeta no
//                    baja de 143 px (la fila de la etiqueta, la placa de 76 px, el aire de abajo y el filete, para que
//                    una tarjeta con foto y una con pictograma midan lo mismo: responsive.css)
//     438 a 699:     0.5L − 44 de ancho (175 a 438, 305.5 a 699) y 0.375L − 37 de alto (marco de 4:3)
//     700 a 1099:    0.5L − 66 (284 a 700, 483.5 a 1099) y 0.375L − 57.5
//   Tarjeta de una lista con barra lateral (tres por fila) desde 1100: 0.25L − 72 × 0.1875L − 62 (203 × 144.25 a 1100,
//     267.75 × 192.81 a 1359); desde 1360, 0.25L − 260/3 × 0.1875L − 73 (253.33 × 182 a 1360) hasta que la lámina deja
//     de crecer (L = 1440): 273.33 × 197.
//   Tarjeta de una fila de cuatro desde 1100: 0.25L − 70 × 0.1875L − 60.5 (205 × 145.75 a 1100, 269.75 × 194.31 a 1359);
//     desde 1360, 0.25L − 85 × 0.1875L − 71.75 (255 × 183.25 a 1360) hasta L = 1440: 275 × 198.25.
//   Ficha (el contenido del marco menos el relleno del <img>):
//     hasta 699:     L − 80 × 2L/3 − 152/3 (240 × 162.67 a 320, 619 × 415.33 a 699): el marco de 3:2 de todo el ancho
//     700 a 881:     L − 96 × 0.34V − 40 (604 × 198 a 700, 785 × 259.5 a 881): el alto del marco es
//                    clamp(200px, 34vw, 300px) y vw cuenta la ventana, con su barra
//     882 a 1099:    L − 96 × 260 (786 × 259.88 a 882, donde 34vw todavía no llega a 300; 1003 × 260 a 1099): se
//                    declara 259.88 de alto en todo el rango
//     1100 a 1359:   7L/12 − 362/3 × 0.4375L − 102.52 (521 × 378.73 a 1100, 672.08 × 492.04 a 1359): 7 de las 12
//                    columnas, con el marco de 4:3
//     desde 1360:    7L/12 − 446/3 × 0.4375L − 123.52 (644.67 × 471.48 a 1360) hasta L = 1440: 691.33 × 506.48
//   En computadora el marco de la ficha tiene además un alto máximo, el de la pantalla menos la cabecera y el crédito
//   (producto.css): las medidas son con 900 px de alto, donde no lo alcanza; en una pantalla de menos de unos 700 px de
//   alto el marco es más bajo que esto y una foto que limita el alto ocupa menos de lo que se declara.
// La barra de desplazamiento: en una computadora con Windows ocupa de 15 a 17 px. `vw` y las condiciones de `sizes`
// cuentan la ventana con su barra y la página no: desde 700 px cada caja se declara para una barra de 17 px
// (L = V − 17), así que `sizes` nunca dice más de lo que la foto ocupa, con barra o sin ella; sin barra (un teléfono,
// una tableta, una Mac) dice hasta 17 × la pendiente de la caja menos: 17 px en la ficha de tableta (L − 96), 9.9 en la
// ficha de computadora para una foto que llena el ancho (7L/12) y unos 10.2 para una que llena el alto (17 × 0.4375 ×
// su proporción), 8.5 en la tarjeta de tableta y unos 4.5 en las de computadora. Hasta 699 px se declara la caja sin
// barra. Con 17 px la lámina llega a su ancho completo a 1457 px de ventana.
// Las dos tarjetas miden en computadora menos de 320 px: a densidad 1 el navegador baja siempre el archivo de 320.
// Medido (Chromium, de 320 a 1920 px de ventana, fotos horizontales, cuadradas y verticales en los tres lugares): lo
// declarado nunca pasa de lo que ocupa la foto en más de 0.025 px (el navegador redondea la caja a 1/64 de px, y una
// foto el doble de ancha que alta duplica ese redondeo), con barra de 0, 15 o 17 px desde 700, ni baja de 0.93 × lo que ocupa − 2 px sin barra; la mayor diferencia por debajo es la de la barra,
// 17 px (2.8 %) en la ficha de tableta a 700 px.
// Quedan fuera, sin prometer nada:
//   - una ventana de menos de 320 px;
//   - una ventana de computadora de menos de 700 px con barra: hasta 699 px se declara la caja sin barra, así que con
//     una de 17 px se declaran hasta 17 px más de lo que ocupa la foto en la ficha y 8.5 en la tarjeta;
//   - la ficha en una pantalla de computadora de menos de unos 700 px de alto (arriba);
//   - la letra agrandada en el navegador: en celular el mínimo del marco de la tarjeta crece con la fila de la etiqueta
//     (141.9 px de caja con la letra al doble, hasta unos 477 px de ventana), y una foto que limita el alto ocupa hasta
//     un 12 % más de lo que se declara. Si además la lámina es angosta para su letra (menos de 17rem), las tarjetas van
//     una por fila y la foto ocupa unas dos veces lo declarado: el navegador puede agrandar el archivo de 320.
// La proporción de la foto (ancho ÷ alto) decide qué lado de la caja la limita: ocupa todo el ancho si es al menos la
// de la caja, y si no, el alto por su proporción. La proporción de la caja cambia un poco dentro de un rango; cuando la
// de la foto cae entre la del principio y la del final, el rango se parte en el ancho de ventana donde las dos son
// iguales (`photoSizes` agrega esa condición), y la foto declara siempre el menor de los dos lados.
// Los números se escriben con dos decimales en vw y uno en px, redondeados hacia abajo: lo que se declara nunca pasa de
// la caja. Un rango se agrega con una entrada en PHOTO_BOXES; si cambian esos marcos en las hojas de estilo, se miden
// otra vez y se cambia la tabla.

/** Formato de los archivos de una foto. */
export const PHOTO_FORMAT = /** @type {'webp'} */ ('webp');

/** Anchos de los archivos que nombra cada lista, de menor a mayor, para un archivo de 1000 px o más ancho. */
export const PHOTO_WIDTHS = Object.freeze({ card: Object.freeze([320, 640]), page: Object.freeze([320, 640, 1000]) });

/** @typedef {'card' | 'card-row' | 'page'} PhotoPlace */

/** Los lugares de una foto y la lista de archivos de cada uno: las dos tarjetas comparten la suya. */
const LISTS = Object.freeze({ card: PHOTO_WIDTHS.card, 'card-row': PHOTO_WIDTHS.card, page: PHOTO_WIDTHS.page });

/** Barra de desplazamiento que se descuenta del ancho de la página desde `SCROLLBAR_FROM` px de ventana. */
export const SCROLLBAR_ALLOWANCE = 17;
export const SCROLLBAR_FROM = 700;
/** Ventana más angosta que se considera: el sitio se diseña desde 320 px. */
const NARROWEST_WINDOW = 320;

/**
 * Una medida de la caja: `[a, b]` vale a × L + b px, con L el ancho de la página; `[a, b, 'vw']` vale a × V + b px,
 * con V el ancho de la ventana (lo que la hoja de estilos escribe en vw, que cuenta la barra).
 * @typedef {readonly [number, number] | readonly [number, number, 'vw']} BoxLength
 */
/**
 * Un rango de anchos de ventana: hasta `upTo` px (la condición `(max-width: …px)`; `null` en el último) y la caja de la
 * foto en él.
 * @typedef {{ upTo: number | null, width: BoxLength, height: BoxLength }} BoxRange
 */

/** @type {readonly BoxRange[]} Los tres primeros rangos, iguales para las dos tarjetas. */
const CARD_UP_TO_1099 = [
  // El marco no baja de 143 px (127 de caja con sus 8 px de relleno): 0.375L − 37 lo alcanza a 437.3 px.
  { upTo: 437, width: [0.5, -44], height: [0, 127] },
  { upTo: 699, width: [0.5, -44], height: [0.375, -37] },
  { upTo: 1099, width: [0.5, -66], height: [0.375, -57.5] },
];

/**
 * Las cajas de cada lugar, por rangos de menor a mayor. Desde 1456 px de ventana (con la barra de 17) la lámina ya no
 * crece.
 * @type {Readonly<Record<PhotoPlace, readonly BoxRange[]>>}
 */
export const PHOTO_BOXES = Object.freeze({
  // Tres tarjetas en las 9 columnas junto a la barra lateral.
  card: Object.freeze(/** @type {BoxRange[]} */ ([
    ...CARD_UP_TO_1099,
    { upTo: 1359, width: [0.25, -72], height: [0.1875, -62] },
    { upTo: 1456, width: [0.25, -260 / 3], height: [0.1875, -73] },
    { upTo: null, width: [0, 820 / 3], height: [0, 197] },
  ])),
  // Cuatro tarjetas sobre las 12 columnas.
  'card-row': Object.freeze(/** @type {BoxRange[]} */ ([
    ...CARD_UP_TO_1099,
    { upTo: 1359, width: [0.25, -70], height: [0.1875, -60.5] },
    { upTo: 1456, width: [0.25, -85], height: [0.1875, -71.75] },
    { upTo: null, width: [0, 275], height: [0, 198.25] },
  ])),
  page: Object.freeze(/** @type {BoxRange[]} */ ([
    { upTo: 699, width: [1, -80], height: [2 / 3, -152 / 3] },
    { upTo: 881, width: [1, -96], height: [0.34, -40, 'vw'] },
    // 260 px desde 883; a 882 el marco mide 299.88 (34vw) y la caja 259.88: se declara el menor.
    { upTo: 1099, width: [1, -96], height: [0, 259.88] },
    { upTo: 1359, width: [7 / 12, -362 / 3], height: [0.4375, -102.52] },
    { upTo: 1456, width: [7 / 12, -446 / 3], height: [0.4375, -123.52] },
    { upTo: null, width: [0, 2074 / 3], height: [0, 506.48] },
  ])),
});

/** @param {unknown} place @returns {readonly number[]} */
function widthsOf(place) {
  if (typeof place !== 'string' || !Object.prototype.hasOwnProperty.call(LISTS, place)) throw new RangeError(`El lugar de la foto es «card», «card-row» o «page»; llegó «${String(place)}».`);
  return LISTS[/** @type {PhotoPlace} */ (place)];
}

/**
 * Anchos de los archivos que nombra el `srcset` de una foto de `fileWidth` px de ancho en `place`: los de su lista
 * (`PHOTO_WIDTHS`: la de la tarjeta en los dos lugares de tarjeta), con los mayores que el archivo cambiados por el ancho
 * del archivo.
 * @param {PhotoPlace} place
 * @param {number} fileWidth Ancho del archivo en píxeles, entero positivo.
 * @returns {number[]}
 */
export function photoWidths(place, fileWidth) {
  const list = widthsOf(place);
  if (!Number.isInteger(fileWidth) || fileWidth <= 0) throw new RangeError(`El ancho del archivo debe ser un número entero mayor que cero; llegó «${String(fileWidth)}».`);
  return fileWidth >= list[list.length - 1] ? [...list] : [...list.filter(width => width < fileWidth), fileWidth];
}

/**
 * Los archivos que nombra el `srcset` de una foto de `fileWidth` × `fileHeight` px en `place`, de menor a mayor, cada
 * uno con lo que se pide a `getImage` de astro:assets: el formato, el ancho (`photoWidths`) y el alto que le da la
 * proporción del archivo original, redondeado (nunca menos de 1). Dependen solo de la foto y del ancho, no del lugar:
 * un ancho que nombran la tarjeta y la ficha es el mismo archivo. El `src` del <img> es el último, el más ancho.
 * @param {PhotoPlace} place
 * @param {number} fileWidth Ancho del archivo en píxeles, entero positivo.
 * @param {number} fileHeight Alto del archivo en píxeles, entero positivo.
 * @returns {{ format: 'webp', width: number, height: number }[]}
 */
export function photoFiles(place, fileWidth, fileHeight) {
  const widths = photoWidths(place, fileWidth);
  if (!Number.isInteger(fileHeight) || fileHeight <= 0) throw new RangeError(`El alto del archivo debe ser un número entero mayor que cero; llegó «${String(fileHeight)}».`);
  return widths.map(width => ({ format: PHOTO_FORMAT, width, height: Math.max(1, Math.round((width * fileHeight) / fileWidth)) }));
}

/**
 * Lo que se declara de una medida de la caja en un rango que empieza en `from` px de ventana: [vw, px], el ancho de la
 * ventana en vw y el resto en px. Desde SCROLLBAR_FROM, L = V − SCROLLBAR_ALLOWANCE.
 * @param {BoxLength} length
 * @param {number} from
 * @returns {[number, number]}
 */
function declared([a, b, unit], from) {
  const allowance = unit === 'vw' || from < SCROLLBAR_FROM ? 0 : a * SCROLLBAR_ALLOWANCE;
  return [100 * a, b - allowance];
}

/** Valor en px de [vw, px] a `windowWidth` px de ventana. @param {[number, number]} length @param {number} windowWidth */
const valueAt = ([vw, px], windowWidth) => (vw * windowWidth) / 100 + px;

/**
 * Una longitud de `sizes` con calc() de vw y px, redondeada hacia abajo: vw con dos decimales, px con uno.
 * @param {[number, number]} length
 */
function lengthText([vw, px]) {
  const down = (/** @type {number} */ value, /** @type {number} */ scale) => Number((Math.floor(value * scale + 1e-6) / scale).toFixed(2));
  const v = down(vw, 100);
  const p = down(px, 10);
  if (v === 0) return `${p}px`;
  if (p === 0) return `${v}vw`;
  return `calc(${v}vw ${p < 0 ? '-' : '+'} ${Math.abs(p)}px)`;
}

/**
 * `sizes` de una foto de proporción `ratio` (ancho / alto) según la tabla de cajas de su lugar: por cada rango, el lado
 * de la caja que limita a la foto (todo el ancho, o el alto por la proporción) y, si eso cambia dentro del rango, una
 * condición más en el ancho de ventana donde cambia.
 * @param {readonly BoxRange[]} ranges
 * @param {number} ratio
 * @returns {string}
 */
function sizesFromBoxes(ranges, ratio) {
  /** @type {string[]} */
  const parts = [];
  let from = NARROWEST_WINDOW;
  for (const range of ranges) {
    const upTo = range.upTo ?? Number.POSITIVE_INFINITY;
    const width = declared(range.width, from);
    const [hv, hp] = declared(range.height, from);
    const height = /** @type {[number, number]} */ ([hv * ratio, hp * ratio]);
    // El lado menor al principio del rango; si el otro se vuelve menor antes del final, se cambia donde se cruzan.
    const widthFirst = valueAt(width, from) <= valueAt(height, from);
    const [first, second] = widthFirst ? [width, height] : [height, width];
    const slope = first[0] - second[0];
    const cross = slope > 0 ? ((second[1] - first[1]) * 100) / slope : Number.POSITIVE_INFINITY;
    const condition = (/** @type {number} */ max) => (Number.isFinite(max) ? `(max-width: ${max}px) ` : '');
    if (cross > from && cross < upTo) {
      parts.push(`${condition(Math.floor(cross))}${lengthText(first)}`, `${condition(upTo)}${lengthText(second)}`);
    } else {
      parts.push(`${condition(upTo)}${lengthText(first)}`);
    }
    from = upTo + 1;
  }
  return parts.join(', ');
}

/**
 * `sizes` de una foto de proporción `ratio` (ancho / alto) en `place`: el ancho que ocupa contenida en su caja, rango
 * por rango de anchos de ventana.
 * @param {PhotoPlace} place
 * @param {number} ratio Ancho entre alto de la foto, mayor que cero.
 * @returns {string}
 */
export function photoSizes(place, ratio) {
  widthsOf(place);
  if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio <= 0) throw new RangeError(`La proporción de la foto debe ser un número mayor que cero; llegó «${String(ratio)}».`);
  return sizesFromBoxes(PHOTO_BOXES[/** @type {PhotoPlace} */ (place)], ratio);
}
