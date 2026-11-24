import test from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_FORMAT, PHOTO_WIDTHS, photoFiles, photoSizes, photoWidths } from '../src/lib/photo-sizes.mjs';

// Medidas de la foto de un producto (src/lib/photo-sizes.mjs): los anchos de sus archivos y `sizes`, el ancho que ocupa
// contenida en el marco de la tarjeta y de la ficha. Lo esperado está escrito a mano: los anchos acordados y, para
// `sizes`, las medidas de los marcos que dice el módulo.

test('tarjeta: una foto de 4:3 llena el marco; una cuadrada y una alta ocupan el alto por su proporción; una ancha, todo el ancho', () => {
  // La caja de la tarjeta de una lista (V: ancho de la ventana; desde 700 px, con la barra de 17 px descontada):
  // celular hasta 382 px 50vw − 0.5 × 142 (el marco de la tarjeta no baja de 143 px) y de 383 a 699
  // 50vw − 0.5 × 37.5vw − 1.375; tableta 50vw − 34 × 31.25vw − 22.25; 1100 a 1359 25vw − 29.5 × 18.75vw − 23.125;
  // 1360 a 1456 18.75vw − 31.375 × 14.0625vw − 24.53125; desde 1457, 241.8125 × 180.359375. Una foto más alta que la
  // caja declara el alto por su proporción. Se escribe con dos decimales en vw y uno en px, hacia abajo.
  // 4:3: más alta que la caja desde 383 px (la caja es un poco más ancha que 4:3 por el filete de 1 px):
  // 37.5 × 4/3 = 50 y 1.375 × 4/3 = 1.83; 31.25 × 4/3 = 41.67 y 22.25 × 4/3 = 29.67; 18.75 × 4/3 = 25 y 30.83;
  // 14.0625 × 4/3 = 18.75 y 32.71; 180.36 × 4/3 = 240.48. Hasta 382 px la caja mide 142 de alto, donde la foto
  // ocuparía 142 × 4/3 = 189.33 de ancho: la limita el ancho de la caja mientras 50vw − 0.5 es menor (hasta 379.67 px)
  // y el alto después.
  assert.equal(photoSizes('card', 4 / 3), '(max-width: 379px) calc(50vw - 0.5px), (max-width: 382px) 189.3px, (max-width: 699px) calc(50vw - 1.9px), (max-width: 1099px) calc(41.66vw - 29.7px), (max-width: 1359px) calc(25vw - 30.9px), (max-width: 1456px) calc(18.75vw - 32.8px), 240.4px');
  // 1:1: el alto de la caja en cada rango (142 px hasta 382 px de ventana).
  assert.equal(photoSizes('card', 1), '(max-width: 382px) 142px, (max-width: 699px) calc(37.5vw - 1.4px), (max-width: 1099px) calc(31.25vw - 22.3px), (max-width: 1359px) calc(18.75vw - 23.2px), (max-width: 1456px) calc(14.06vw - 24.6px), 180.3px');
  // 0.6: 142 × 0.6 = 85.2; 37.5 × 0.6 = 22.5 y 0.825; 18.75 y 13.35; 11.25 y 13.875; 8.4375 y 14.72; 108.22.
  assert.equal(photoSizes('card', 0.6), '(max-width: 382px) 85.2px, (max-width: 699px) calc(22.5vw - 0.9px), (max-width: 1099px) calc(18.75vw - 13.4px), (max-width: 1359px) calc(11.25vw - 13.9px), (max-width: 1456px) calc(8.43vw - 14.8px), 108.2px');
  // 2:1 y más ancha: todo el ancho en todos los rangos.
  assert.equal(photoSizes('card', 2), '(max-width: 382px) calc(50vw - 0.5px), (max-width: 699px) calc(50vw - 0.5px), (max-width: 1099px) calc(50vw - 34px), (max-width: 1359px) calc(25vw - 29.5px), (max-width: 1456px) calc(18.75vw - 31.4px), 241.8px');
  assert.equal(photoSizes('card', 1000 / 189), '(max-width: 382px) calc(50vw - 0.5px), (max-width: 699px) calc(50vw - 0.5px), (max-width: 1099px) calc(50vw - 34px), (max-width: 1359px) calc(25vw - 29.5px), (max-width: 1456px) calc(18.75vw - 31.4px), 241.8px');
});

test('ficha: una foto más ancha que la caja ocupa todo el ancho, y una más alta el alto por su proporción, en cada rango', () => {
  // La caja de la ficha (V: ancho de la ventana; desde 700 px, con la barra de 17 px descontada del ancho):
  // celular 100vw − 40 × 75vw − 24; 700 a 881 100vw − 115 × 34vw − 40 (el alto del marco es 34vw, que cuenta la
  // barra); 882 a 1099 100vw − 115 × 259.88; 1100 a 1359 58.33vw − 115.5 × 43.75vw − 146.625; 1360 a 1456
  // 58.33vw − 159.5 × 43.75vw − 167.625; desde 1457, 690.42 × 469.81.
  // 4:3: todo el ancho en celular; el alto por 4/3 en los demás: 45.33vw − 53.33; 346.51; 58.33vw − 195.5; 223.5; 626.42.
  assert.equal(photoSizes('page', 4 / 3), '(max-width: 699px) calc(100vw - 40px), (max-width: 881px) calc(45.33vw - 53.4px), (max-width: 1099px) 346.5px, (max-width: 1359px) calc(58.33vw - 195.5px), (max-width: 1456px) calc(58.33vw - 223.5px), 626.4px');
  // 1.3: en celular la caja pasa de 1.296 (320 px) a 1.317 (699): todo el ancho hasta 100vw − 40 = 1.3 × (75vw − 24),
  // a 351.6 px, y el alto por 1.3 después (97.5vw − 31.2).
  assert.equal(photoSizes('page', 1.3), '(max-width: 351px) calc(100vw - 40px), (max-width: 699px) calc(97.5vw - 31.2px), (max-width: 881px) calc(44.2vw - 52px), (max-width: 1099px) 337.8px, (max-width: 1359px) calc(56.87vw - 190.7px), (max-width: 1456px) calc(56.87vw - 218px), 610.7px');
  // 1.28: 75 × 1.28 = 96 y 24 × 1.28 = 30.72.
  assert.equal(photoSizes('page', 1.28), '(max-width: 699px) calc(96vw - 30.8px), (max-width: 881px) calc(43.52vw - 51.2px), (max-width: 1099px) 332.6px, (max-width: 1359px) calc(56vw - 187.7px), (max-width: 1456px) calc(56vw - 214.6px), 601.3px');
  assert.equal(photoSizes('page', 1), '(max-width: 699px) calc(75vw - 24px), (max-width: 881px) calc(34vw - 40px), (max-width: 1099px) 259.8px, (max-width: 1359px) calc(43.75vw - 146.7px), (max-width: 1456px) calc(43.75vw - 167.7px), 469.8px');
  // 0.6: 45vw − 14.4; 20.4vw − 24; 155.93; 26.25vw − 87.98; 26.25vw − 100.58; 281.89.
  assert.equal(photoSizes('page', 0.6), '(max-width: 699px) calc(45vw - 14.4px), (max-width: 881px) calc(20.4vw - 24px), (max-width: 1099px) 155.9px, (max-width: 1359px) calc(26.25vw - 88px), (max-width: 1456px) calc(26.25vw - 100.6px), 281.8px');
  // Muy ancha: el ancho de la caja en todos los rangos.
  assert.equal(photoSizes('page', 1000 / 189), '(max-width: 699px) calc(100vw - 40px), (max-width: 881px) calc(100vw - 115px), (max-width: 1099px) calc(100vw - 115px), (max-width: 1359px) calc(58.33vw - 115.5px), (max-width: 1456px) calc(58.33vw - 159.5px), 690.4px');
});

test('ninguna proporción da un ancho mayor que el marco, y una foto más ancha nunca ocupa menos', () => {
  // `sizes` evaluado en cada ancho de ventana (ver declaredWidth, abajo), en los tres lugares: nunca más que el ancho de
  // la caja, y nunca menos para una foto más ancha.
  for (const place of ['card', 'card-row', 'page']) {
    for (let width = 320; width <= 1920; width += 7) {
      const frame = (place === 'page' ? pageBox(width, 0) : cardBox(place, width, 0))[0];
      let previous = 0;
      for (let ratio = 0.1; ratio <= 8; ratio += 0.01) {
        const declared = declaredWidth(photoSizes(place, ratio), width);
        assert.ok(declared <= frame + 1e-9, `${place} ${width}, ${ratio}: ${declared} > ${frame}`);
        assert.ok(declared >= previous - 1e-9, `${place} ${width}, ${ratio}: ${declared} después de ${previous}`);
        previous = declared;
      }
    }
  }
});

test('un lugar o una proporción que no son válidos se rechazan con un mensaje', () => {
  assert.throws(() => photoSizes('lista', 1), /El lugar de la foto es «card», «card-row» o «page»; se recibió «lista»/);
  for (const ratio of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '1']) {
    assert.throws(() => photoSizes('card', ratio), /La proporción de la foto debe ser un número mayor que cero/, String(ratio));
  }
});

test('una foto se publica solo en WebP, en 320, 640 y 1000 px; la tarjeta nombra solo 320 y 640', () => {
  assert.equal(PHOTO_FORMAT, 'webp');
  assert.deepEqual(PHOTO_WIDTHS, { card: [320, 640], page: [320, 640, 1000] });
  assert.ok(Object.isFrozen(PHOTO_WIDTHS) && Object.isFrozen(PHOTO_WIDTHS.card) && Object.isFrozen(PHOTO_WIDTHS.page));
});

test('un ancho mayor que el del archivo se cambia por el del archivo, y la lista nunca pasa de tres archivos', () => {
  const cases = [
    // [ancho del archivo, tarjeta, ficha]
    [2000, [320, 640], [320, 640, 1000]],
    [1000, [320, 640], [320, 640, 1000]],
    [999, [320, 640], [320, 640, 999]],
    [700, [320, 640], [320, 640, 700]],
    [640, [320, 640], [320, 640]],
    [639, [320, 639], [320, 639]],
    [400, [320, 400], [320, 400]],
    [320, [320], [320]],
    [124, [124], [124]],
  ];
  for (const [width, card, page] of cases) {
    assert.deepEqual(photoWidths('card', width), card, `tarjeta, ${width}`);
    assert.deepEqual(photoWidths('page', width), page, `ficha, ${width}`);
  }
  // Los archivos de una foto son los de la ficha: la tarjeta no nombra ninguno que la ficha no tenga.
  for (let width = 1; width <= 2400; width++) {
    const card = photoWidths('card', width);
    const page = photoWidths('page', width);
    assert.ok(card.every(value => page.includes(value) && value <= width && value <= 640), `${width}: ${card} / ${page}`);
    assert.ok(page.length <= 3 && page.every(value => value <= width && value <= 1000), `${width}: ${page}`);
  }
  // Devuelve una lista nueva cada vez: cambiarla no cambia PHOTO_WIDTHS.
  photoWidths('page', 2000).push(1);
  assert.deepEqual(PHOTO_WIDTHS.page, [320, 640, 1000]);
});

test('lo que se pide a getImage: un archivo por ancho, en WebP, con el alto de la proporción del original', () => {
  const sizes = files => files.map(({ format, width, height }) => `${format} ${width}×${height}`);
  assert.deepEqual(sizes(photoFiles('card', 1200, 900)), ['webp 320×240', 'webp 640×480']);
  assert.deepEqual(sizes(photoFiles('page', 1200, 900)), ['webp 320×240', 'webp 640×480', 'webp 1000×750']);
  assert.deepEqual(sizes(photoFiles('page', 700, 525)), ['webp 320×240', 'webp 640×480', 'webp 700×525']);
  assert.deepEqual(sizes(photoFiles('card', 400, 600)), ['webp 320×480', 'webp 400×600']);
  assert.deepEqual(sizes(photoFiles('card', 124, 600)), ['webp 124×600']);
  // 999 × 1000: 320 × 1000 / 999 = 320.3 y 640 × 1000 / 999 = 640.6. Con la proporción redondeada del `src` de la
  // tarjeta (640 × 641) el de 320 saldría de 321 de alto; con la del original, de 320, como en la ficha.
  assert.deepEqual(sizes(photoFiles('card', 999, 1000)), ['webp 320×320', 'webp 640×641']);
  assert.deepEqual(sizes(photoFiles('page', 999, 1000)), ['webp 320×320', 'webp 640×641', 'webp 999×1000']);
  // 1000 × 189: 320 × 189 / 1000 = 60.48 y 640 × 189 / 1000 = 120.96.
  assert.deepEqual(sizes(photoFiles('page', 1000, 189)), ['webp 320×60', 'webp 640×121', 'webp 1000×189']);
  // Muy ancha: el alto nunca es 0.
  assert.deepEqual(sizes(photoFiles('page', 4000, 1)), ['webp 320×1', 'webp 640×1', 'webp 1000×1']);
});

test('la tarjeta y la ficha piden los mismos archivos: cada archivo de la tarjeta es igual a uno de la ficha', () => {
  for (let width = 1; width <= 2400; width += 7) {
    for (const height of [1, 189, 339, 525, 600, 999, 1000, 1131, 1748, 1868, 4000]) {
      const card = photoFiles('card', width, height);
      const page = photoFiles('page', width, height);
      for (const file of card) assert.ok(page.some(other => other.width === file.width && other.height === file.height && other.format === file.format), `${width} × ${height}: ${JSON.stringify(file)}`);
      // El más ancho de la ficha tiene las medidas del original cuando el original no pasa de 1000 px.
      if (width <= 1000) assert.deepEqual([page.at(-1).width, page.at(-1).height], [width, height], `${width} × ${height}`);
    }
  }
});

test('un ancho, un alto o un lugar que no son válidos se rechazan con un mensaje', () => {
  for (const width of [0, -320, 320.5, Number.NaN, '640']) {
    assert.throws(() => photoWidths('page', width), /El ancho del archivo debe ser un número entero mayor que cero/, String(width));
  }
  assert.throws(() => photoWidths('ficha', 640), /El lugar de la foto es «card», «card-row» o «page»; se recibió «ficha»/);
  assert.throws(() => photoFiles('tarjeta', 640, 480), /El lugar de la foto es «card», «card-row» o «page»; se recibió «tarjeta»/);
  assert.throws(() => photoFiles('page', 0, 480), /El ancho del archivo debe ser un número entero mayor que cero/);
  for (const height of [0, -1, 1.5, Number.NaN, '480']) {
    assert.throws(() => photoFiles('page', 640, height), /El alto del archivo debe ser un número entero mayor que cero/, String(height));
  }
});

// Las cajas de la foto medidas en Chromium (el <img> menos su relleno), escritas aquí a mano desde las hojas de estilo:
// L es el ancho de la página, la ventana de `width` px menos su barra de desplazamiento de `scrollbar` px.
function cardBox(place, width, scrollbar) {
  const L = width - scrollbar;
  let w;
  // En celular el marco de la tarjeta mide 4:3 del ancho y nunca menos de 143 px (la fila de la etiqueta, la placa de
  // 76 px, el aire de abajo y el filete: responsive.css): la caja no baja de 142 px de alto, hasta 382 px de ventana.
  if (width <= 699) { w = 0.5 * L - 0.5; return [w, Math.max(0.75 * w - 1, 142)]; }
  else if (width <= 1099) return [0.5 * L - 25.5, (0.5 * L - 25.5) / 1.6 - 1];
  else if (width <= 1359) w = 0.25 * L - 25.25;
  else w = place === 'card' ? 0.1875 * Math.min(L, 1440) - 28.1875 : 0.25 * Math.min(L, 1440) - 37.25;
  return [w, 0.75 * w - 1];
}

// El ancho que declara `sizes` a una ventana de `width` px: la primera condición que se cumple y su longitud, con
// `vw` contado sobre la ventana entera (como lo cuenta el navegador, con la barra).
function declaredWidth(sizes, width) {
  for (const part of sizes.split(', ')) {
    const match = part.match(/^(?:\(max-width: (\d+)px\) )?(.+)$/);
    if (match[1] !== undefined && width > Number(match[1])) continue;
    const length = match[2];
    const calc = length.match(/^calc\(([\d.]+)vw ([-+]) ([\d.]+)px\)$/);
    if (calc) return (Number(calc[1]) * width) / 100 + (calc[2] === '-' ? -1 : 1) * Number(calc[3]);
    if (/^[\d.]+vw$/.test(length)) return (parseFloat(length) * width) / 100;
    if (/^[\d.]+px$/.test(length)) return parseFloat(length);
    throw new Error(`longitud desconocida: ${length}`);
  }
  throw new Error(`ninguna condición se cumple a ${width} px: ${sizes}`);
}

const CARD_RATIOS = [['1000 × 189', 1000 / 189], ['3:2', 1.5], ['4:3', 4 / 3], ['1:1', 1], ['1:2', 0.5], ['124 × 600', 124 / 600]];

test('las dos tarjetas: `sizes` exacto de seis proporciones, escrito a mano desde las cajas medidas', () => {
  // Tarjeta de una lista (barra lateral): desde 1360, cuatro en 9 columnas, 18.75vw − 31.375 × 14.0625vw − 24.53125 (con
  // la barra de 17 px) hasta 1456, y la caja completa de 241.8125 × 180.359375 desde 1457.
  // Tarjeta de una fila de cuatro: desde 1360, 25vw − 41.5 × 18.75vw − 32.125 hasta 1445, y desde 1446 (donde ese ancho
  // llega a 320) la caja de 320 × 239 (0.75 × 320 − 1): 320 px y no más.
  // Hasta 1359 las dos son iguales, y hasta 382 px la caja mide 142 de alto: 142 × 1 = 142, 142 × 0.5 = 71 y
  // 142 × 0.2067 = 29.35. 3:2 es más ancha que la caja salvo en tableta (16:10), donde la limita el alto:
  // 31.25 × 1.5 = 46.875 y 22.25 × 1.5 = 33.375. 1:2: 37.5 × 0.5 = 18.75 y 0.6875; 15.625 y 11.125; 9.375 y 11.5625;
  // 7.03125 y 12.27; 90.18; en la fila 9.375 y 16.06, 119.5. 124 × 600 (0.2067): 7.75 y 0.28; 6.458 y 4.598; 3.875 y
  // 4.779; 2.906 y 5.07; 37.27; en la fila 3.875 y 6.64, 49.39.
  const expected = {
    card: [
      '(max-width: 382px) calc(50vw - 0.5px), (max-width: 699px) calc(50vw - 0.5px), (max-width: 1099px) calc(50vw - 34px), (max-width: 1359px) calc(25vw - 29.5px), (max-width: 1456px) calc(18.75vw - 31.4px), 241.8px',
      '(max-width: 382px) calc(50vw - 0.5px), (max-width: 699px) calc(50vw - 0.5px), (max-width: 1099px) calc(46.87vw - 33.4px), (max-width: 1359px) calc(25vw - 29.5px), (max-width: 1456px) calc(18.75vw - 31.4px), 241.8px',
      '(max-width: 379px) calc(50vw - 0.5px), (max-width: 382px) 189.3px, (max-width: 699px) calc(50vw - 1.9px), (max-width: 1099px) calc(41.66vw - 29.7px), (max-width: 1359px) calc(25vw - 30.9px), (max-width: 1456px) calc(18.75vw - 32.8px), 240.4px',
      '(max-width: 382px) 142px, (max-width: 699px) calc(37.5vw - 1.4px), (max-width: 1099px) calc(31.25vw - 22.3px), (max-width: 1359px) calc(18.75vw - 23.2px), (max-width: 1456px) calc(14.06vw - 24.6px), 180.3px',
      '(max-width: 382px) 71px, (max-width: 699px) calc(18.75vw - 0.7px), (max-width: 1099px) calc(15.62vw - 11.2px), (max-width: 1359px) calc(9.37vw - 11.6px), (max-width: 1456px) calc(7.03vw - 12.3px), 90.1px',
      '(max-width: 382px) 29.3px, (max-width: 699px) calc(7.75vw - 0.3px), (max-width: 1099px) calc(6.45vw - 4.6px), (max-width: 1359px) calc(3.87vw - 4.8px), (max-width: 1456px) calc(2.9vw - 5.1px), 37.2px',
    ],
    'card-row': [
      '(max-width: 382px) calc(50vw - 0.5px), (max-width: 699px) calc(50vw - 0.5px), (max-width: 1099px) calc(50vw - 34px), (max-width: 1359px) calc(25vw - 29.5px), (max-width: 1445px) calc(25vw - 41.5px), 320px',
      '(max-width: 382px) calc(50vw - 0.5px), (max-width: 699px) calc(50vw - 0.5px), (max-width: 1099px) calc(46.87vw - 33.4px), (max-width: 1359px) calc(25vw - 29.5px), (max-width: 1445px) calc(25vw - 41.5px), 320px',
      '(max-width: 379px) calc(50vw - 0.5px), (max-width: 382px) 189.3px, (max-width: 699px) calc(50vw - 1.9px), (max-width: 1099px) calc(41.66vw - 29.7px), (max-width: 1359px) calc(25vw - 30.9px), (max-width: 1445px) calc(25vw - 42.9px), 318.6px',
      '(max-width: 382px) 142px, (max-width: 699px) calc(37.5vw - 1.4px), (max-width: 1099px) calc(31.25vw - 22.3px), (max-width: 1359px) calc(18.75vw - 23.2px), (max-width: 1445px) calc(18.75vw - 32.2px), 239px',
      '(max-width: 382px) 71px, (max-width: 699px) calc(18.75vw - 0.7px), (max-width: 1099px) calc(15.62vw - 11.2px), (max-width: 1359px) calc(9.37vw - 11.6px), (max-width: 1445px) calc(9.37vw - 16.1px), 119.5px',
      '(max-width: 382px) 29.3px, (max-width: 699px) calc(7.75vw - 0.3px), (max-width: 1099px) calc(6.45vw - 4.6px), (max-width: 1359px) calc(3.87vw - 4.8px), (max-width: 1445px) calc(3.87vw - 6.7px), 49.3px',
    ],
  };
  for (const [place, list] of Object.entries(expected)) {
    CARD_RATIOS.forEach(([name, ratio], index) => assert.equal(photoSizes(place, ratio), list[index], `${place}, ${name}`));
  }
});

test('una foto cuya proporción cae entre la de la caja al principio y al final de un rango lo parte donde se igualan', () => {
  // 1.342: hasta 382 px la caja de la tarjeta mide 142 de alto y la limita el ancho (190.5 a 382 px, contra
  // 142 × 1.342 = 190.56). De 383 a 699 la caja pasa de 1.3427 a 1.3385: la limita el alto hasta que
  // 50vw − 0.5 = 1.342 × (37.5vw − 1.375), a 413.9 px, y el ancho después. En tableta (16:10) la limita el alto.
  assert.equal(photoSizes('card', 1.342), '(max-width: 382px) calc(50vw - 0.5px), (max-width: 413px) calc(50.32vw - 1.9px), (max-width: 699px) calc(50vw - 0.5px), (max-width: 1099px) calc(41.93vw - 29.9px), (max-width: 1359px) calc(25vw - 29.5px), (max-width: 1456px) calc(18.75vw - 31.4px), 241.8px');
  // 1.606: en tableta la caja pasa de 1.6081 (700 px) a 1.6050 (1099): el ancho la limita desde 50vw − 34 =
  // 1.606 × (31.25vw − 22.25), a 924.6 px.
  assert.equal(photoSizes('card-row', 1.606), '(max-width: 382px) calc(50vw - 0.5px), (max-width: 699px) calc(50vw - 0.5px), (max-width: 924px) calc(50.18vw - 35.8px), (max-width: 1099px) calc(50vw - 34px), (max-width: 1359px) calc(25vw - 29.5px), (max-width: 1445px) calc(25vw - 41.5px), 320px');
});

test('las dos tarjetas declaran lo que ocupa la foto: nunca más, con barra de 0, 15 o 17 px, y poco menos sin barra', () => {
  for (const place of ['card', 'card-row']) {
    for (let ratio = 0.1; ratio <= 8; ratio += 0.01) {
      const sizes = photoSizes(place, ratio);
      for (let width = 320; width <= 1920; width++) {
        const declared = declaredWidth(sizes, width);
        for (const scrollbar of width >= 700 ? [0, 15, 17] : [0]) {
          const [w, h] = cardBox(place, width, scrollbar);
          const occupied = Math.min(w, h * ratio);
          assert.ok(declared <= occupied + 1e-9, `${place} ${ratio} a ${width} px, barra ${scrollbar}: declara ${declared}, ocupa ${occupied}`);
          if (scrollbar === 0) assert.ok(declared >= 0.93 * occupied - 2, `${place} ${ratio} a ${width} px: declara ${declared}, ocupa ${occupied}`);
        }
      }
    }
  }
});

test('`sizes` se escribe con condiciones de medios y calc() de vw y px, sin min(), max() ni clamp()', () => {
  for (const place of ['card', 'card-row', 'page']) {
    for (let ratio = 0.05; ratio <= 10; ratio *= 1.01) {
      assert.doesNotMatch(photoSizes(place, ratio), /min\(|max\(|clamp\(/, `${place} ${ratio}`);
    }
  }
});

test('la tarjeta de una fila de cuatro nombra los mismos archivos que la de una lista', () => {
  for (let width = 1; width <= 2400; width += 3) {
    assert.deepEqual(photoWidths('card-row', width), photoWidths('card', width), String(width));
    assert.deepEqual(photoFiles('card-row', width, 600), photoFiles('card', width, 600), String(width));
  }
  assert.deepEqual(photoWidths('card-row', 2000), [320, 640]);
});

// La caja de la foto de la ficha, medida como la de la tarjeta (ver cardBox).
function pageBox(width, scrollbar) {
  const L = width - scrollbar;
  if (width <= 699) return [L - 40, 0.75 * L - 24];
  if (width <= 1099) return [L - 98, Math.min(Math.max(200, 0.34 * width), 300) - 40];
  if (width <= 1359) return [(7 * L) / 12 - 105.5833, 0.4375 * L - 139.1875];
  return [(7 * Math.min(L, 1440)) / 12 - 149.5833, 0.4375 * Math.min(L, 1440) - 160.1875];
}

test('ficha: `sizes` exacto de seis proporciones, escrito a mano desde las cajas medidas', () => {
  // 3:2: todo el ancho en celular (más ancha que 1.317); el alto en tableta (51vw − 60; 259.88 × 1.5 = 389.82) y de 1100
  // a 1359 (la caja pasa de 1.572 a 1.512: 65.625vw − 219.94); todo el ancho desde 1360 (la caja, de 1.483 a 1.470).
  // 1:2: 37.5vw − 12; 17vw − 20; 129.94; 21.875vw − 73.31; 21.875vw − 83.81; 234.91. 124 × 600 (0.2067): 15.5vw − 4.96;
  // 7.027vw − 8.27; 53.71; 9.042vw − 30.30; 9.042vw − 34.64; 97.09.
  const expected = [
    '(max-width: 699px) calc(100vw - 40px), (max-width: 881px) calc(100vw - 115px), (max-width: 1099px) calc(100vw - 115px), (max-width: 1359px) calc(58.33vw - 115.5px), (max-width: 1456px) calc(58.33vw - 159.5px), 690.4px',
    '(max-width: 699px) calc(100vw - 40px), (max-width: 881px) calc(51vw - 60px), (max-width: 1099px) 389.8px, (max-width: 1359px) calc(65.62vw - 220px), (max-width: 1456px) calc(58.33vw - 159.5px), 690.4px',
    '(max-width: 699px) calc(100vw - 40px), (max-width: 881px) calc(45.33vw - 53.4px), (max-width: 1099px) 346.5px, (max-width: 1359px) calc(58.33vw - 195.5px), (max-width: 1456px) calc(58.33vw - 223.5px), 626.4px',
    '(max-width: 699px) calc(75vw - 24px), (max-width: 881px) calc(34vw - 40px), (max-width: 1099px) 259.8px, (max-width: 1359px) calc(43.75vw - 146.7px), (max-width: 1456px) calc(43.75vw - 167.7px), 469.8px',
    '(max-width: 699px) calc(37.5vw - 12px), (max-width: 881px) calc(17vw - 20px), (max-width: 1099px) 129.9px, (max-width: 1359px) calc(21.87vw - 73.4px), (max-width: 1456px) calc(21.87vw - 83.9px), 234.9px',
    '(max-width: 699px) calc(15.5vw - 5px), (max-width: 881px) calc(7.02vw - 8.3px), (max-width: 1099px) 53.7px, (max-width: 1359px) calc(9.04vw - 30.4px), (max-width: 1456px) calc(9.04vw - 34.7px), 97px',
  ];
  CARD_RATIOS.forEach(([name, ratio], index) => assert.equal(photoSizes('page', ratio), expected[index], name));
});

test('ficha: una proporción entre la de la caja al principio y al final de un rango lo parte donde se igualan', () => {
  // 3.2: de 882 a 1099 la caja pasa de 2.95 a 3.79: la limita el ancho hasta V − 115 = 259.88 × 3.2 = 831.62, a 946.6 px.
  assert.equal(photoSizes('page', 3.2), '(max-width: 699px) calc(100vw - 40px), (max-width: 881px) calc(100vw - 115px), (max-width: 946px) calc(100vw - 115px), (max-width: 1099px) 831.6px, (max-width: 1359px) calc(58.33vw - 115.5px), (max-width: 1456px) calc(58.33vw - 159.5px), 690.4px');
  // 1.53: de 1100 a 1359 la caja pasa de 1.572 a 1.512: el alto por 1.53 hasta 58.33vw − 115.5 = 1.53 × (43.75vw −
  // 146.625), a 1264.9 px, y el ancho después.
  assert.equal(photoSizes('page', 1.53), '(max-width: 699px) calc(100vw - 40px), (max-width: 881px) calc(52.02vw - 61.2px), (max-width: 1099px) 397.6px, (max-width: 1264px) calc(66.93vw - 224.4px), (max-width: 1359px) calc(58.33vw - 115.5px), (max-width: 1456px) calc(58.33vw - 159.5px), 690.4px');
});

test('ficha: declara lo que ocupa la foto: nunca más, con barra de 0, 15 o 17 px, y poco menos sin barra', () => {
  for (let ratio = 0.1; ratio <= 8; ratio += 0.01) {
    const sizes = photoSizes('page', ratio);
    for (let width = 320; width <= 1920; width++) {
      const declared = declaredWidth(sizes, width);
      for (const scrollbar of width >= 700 ? [0, 15, 17] : [0]) {
        const [w, h] = pageBox(width, scrollbar);
        const occupied = Math.min(w, h * ratio);
        assert.ok(declared <= occupied + 1e-9, `${ratio} a ${width} px, barra ${scrollbar}: declara ${declared}, ocupa ${occupied}`);
        if (scrollbar === 0) assert.ok(declared >= 0.93 * occupied - 2, `${ratio} a ${width} px: declara ${declared}, ocupa ${occupied}`);
      }
    }
  }
});
