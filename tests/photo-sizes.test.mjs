import test from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_FORMAT, PHOTO_WIDTHS, photoFiles, photoSizes, photoWidths } from '../src/lib/photo-sizes.mjs';

// Medidas de la foto de un producto (src/lib/photo-sizes.mjs): los anchos de sus archivos y `sizes`, el ancho que ocupa
// contenida en el marco de la tarjeta y de la ficha. Lo esperado está escrito a mano: los anchos acordados y, para
// `sizes`, las medidas de los marcos que dice el módulo.

test('tarjeta: una foto de 4:3 llena el marco; una cuadrada y una alta ocupan el alto por su proporción; una ancha, todo el ancho', () => {
  // La caja de la tarjeta de una lista (V: ancho de la ventana; desde 700 px, con la barra de 17 px descontada):
  // celular hasta 437 px 50vw − 44 × 127 (el marco de la tarjeta no baja de 143 px) y de 438 a 699
  // 50vw − 44 × 37.5vw − 37; tableta 50vw − 74.5 × 37.5vw − 63.875; 1100 a 1359 25vw − 76.25 × 18.75vw − 65.1875;
  // 1360 a 1456 25vw − 90.92 × 18.75vw − 76.19; desde 1457, 273.33 × 197. Una foto más alta que la caja declara el alto
  // por su proporción. Se escribe con dos decimales en vw y uno en px, hacia abajo.
  // 4:3: más alta que la caja desde 438 px (la caja es un poco más ancha que 4:3 por el relleno de 8 px del <img>):
  // 37.5 × 4/3 = 50 y 37 × 4/3 = 49.33; 63.875 × 4/3 = 85.17; 65.19 × 4/3 = 86.92 y 18.75 × 4/3 = 25; 76.19 × 4/3 =
  // 101.58; 197 × 4/3 = 262.67. Hasta 437 px la caja mide 127 de alto, donde la foto ocuparía 127 × 4/3 = 169.33 de
  // ancho: la limita el ancho de la caja mientras 50vw − 44 es menor (hasta 426.67 px) y el alto después.
  assert.equal(photoSizes('card', 4 / 3), '(max-width: 426px) calc(50vw - 44px), (max-width: 437px) 169.3px, (max-width: 699px) calc(50vw - 49.4px), (max-width: 1099px) calc(50vw - 85.2px), (max-width: 1359px) calc(25vw - 87px), (max-width: 1456px) calc(25vw - 101.6px), 262.6px');
  // 1:1: el alto de la caja en cada rango, y el ancho hasta 342 px (50vw − 44 = 127).
  assert.equal(photoSizes('card', 1), '(max-width: 342px) calc(50vw - 44px), (max-width: 437px) 127px, (max-width: 699px) calc(37.5vw - 37px), (max-width: 1099px) calc(37.5vw - 63.9px), (max-width: 1359px) calc(18.75vw - 65.2px), (max-width: 1456px) calc(18.75vw - 76.2px), 197px');
  // 0.6: 127 × 0.6 = 76.2; 37.5 × 0.6 = 22.5 y 22.2; 38.33; 11.25 y 39.11; 45.71; 118.2.
  assert.equal(photoSizes('card', 0.6), '(max-width: 437px) 76.2px, (max-width: 699px) calc(22.5vw - 22.2px), (max-width: 1099px) calc(22.5vw - 38.4px), (max-width: 1359px) calc(11.25vw - 39.2px), (max-width: 1456px) calc(11.25vw - 45.8px), 118.2px');
  // 2:1 y más ancha: todo el ancho en todos los rangos.
  assert.equal(photoSizes('card', 2), '(max-width: 437px) calc(50vw - 44px), (max-width: 699px) calc(50vw - 44px), (max-width: 1099px) calc(50vw - 74.5px), (max-width: 1359px) calc(25vw - 76.3px), (max-width: 1456px) calc(25vw - 91px), 273.3px');
  assert.equal(photoSizes('card', 1000 / 189), '(max-width: 437px) calc(50vw - 44px), (max-width: 699px) calc(50vw - 44px), (max-width: 1099px) calc(50vw - 74.5px), (max-width: 1359px) calc(25vw - 76.3px), (max-width: 1456px) calc(25vw - 91px), 273.3px');
});

test('ficha: una foto más ancha que la caja ocupa todo el ancho, y una más alta el alto por su proporción, en cada rango', () => {
  // La caja de la ficha (V: ancho de la ventana; desde 700 px, con la barra de 17 px descontada del ancho):
  // celular 100vw − 80 × 66.67vw − 50.67 (el marco es de 3:2 y mide 100vw − 40); 700 a 881 100vw − 113 × 34vw − 40 (el alto del marco es 34vw, que cuenta la
  // barra); 882 a 1099 100vw − 113 × 259.88; 1100 a 1359 58.33vw − 130.58 × 43.75vw − 109.96; 1360 a 1456
  // 58.33vw − 158.58 × 43.75vw − 130.96; desde 1457, 691.33 × 506.48.
  // 4:3: el alto por 4/3 en todos: en celular 88.89vw − 67.56; 45.33vw − 53.33; 346.51; 58.33vw − 146.61; 174.61; 675.31.
  assert.equal(photoSizes('page', 4 / 3), '(max-width: 699px) calc(88.88vw - 67.6px), (max-width: 881px) calc(45.33vw - 53.4px), (max-width: 1099px) 346.5px, (max-width: 1359px) calc(58.33vw - 146.7px), (max-width: 1456px) calc(58.33vw - 174.7px), 675.3px');
  // 1.48: en celular la caja pasa de 1.475 (320 px) a 1.490 (699): todo el ancho hasta 100vw − 80 = 1.48 × (66.67vw −
  // 50.67), a 376 px, y el alto por 1.48 después (98.67vw − 74.99).
  assert.ok(photoSizes('page', 1.48).startsWith('(max-width: 375px) calc(100vw - 80px), (max-width: 699px) calc(98.66vw - 75px), (max-width: 881px) calc(50.32vw - 59.2px), '));
  // 1.3: 66.67 × 1.3 = 86.67 y 50.67 × 1.3 = 65.87.
  assert.equal(photoSizes('page', 1.3), '(max-width: 699px) calc(86.66vw - 65.9px), (max-width: 881px) calc(44.2vw - 52px), (max-width: 1099px) 337.8px, (max-width: 1359px) calc(56.87vw - 143px), (max-width: 1456px) calc(56.87vw - 170.3px), 658.4px');
  // 1.28: 66.67 × 1.28 = 85.33 y 50.67 × 1.28 = 64.85.
  assert.equal(photoSizes('page', 1.28), '(max-width: 699px) calc(85.33vw - 64.9px), (max-width: 881px) calc(43.52vw - 51.2px), (max-width: 1099px) 332.6px, (max-width: 1359px) calc(56vw - 140.8px), (max-width: 1456px) calc(56vw - 167.7px), 648.2px');
  assert.equal(photoSizes('page', 1), '(max-width: 699px) calc(66.66vw - 50.7px), (max-width: 881px) calc(34vw - 40px), (max-width: 1099px) 259.8px, (max-width: 1359px) calc(43.75vw - 110px), (max-width: 1456px) calc(43.75vw - 131px), 506.4px');
  // 0.6: 40vw − 30.4; 20.4vw − 24; 155.93; 26.25vw − 65.98; 26.25vw − 78.58; 303.89.
  assert.equal(photoSizes('page', 0.6), '(max-width: 699px) calc(40vw - 30.4px), (max-width: 881px) calc(20.4vw - 24px), (max-width: 1099px) 155.9px, (max-width: 1359px) calc(26.25vw - 66px), (max-width: 1456px) calc(26.25vw - 78.6px), 303.8px');
  // Muy ancha: el ancho de la caja en todos los rangos.
  assert.equal(photoSizes('page', 1000 / 189), '(max-width: 699px) calc(100vw - 80px), (max-width: 881px) calc(100vw - 113px), (max-width: 1099px) calc(100vw - 113px), (max-width: 1359px) calc(58.33vw - 130.6px), (max-width: 1456px) calc(58.33vw - 158.6px), 691.3px');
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
  assert.throws(() => photoSizes('lista', 1), /El lugar de la foto es «card», «card-row» o «page»; llegó «lista»/);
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
  assert.throws(() => photoWidths('ficha', 640), /El lugar de la foto es «card», «card-row» o «page»; llegó «ficha»/);
  assert.throws(() => photoFiles('tarjeta', 640, 480), /El lugar de la foto es «card», «card-row» o «page»; llegó «tarjeta»/);
  assert.throws(() => photoFiles('page', 0, 480), /El ancho del archivo debe ser un número entero mayor que cero/);
  for (const height of [0, -1, 1.5, Number.NaN, '480']) {
    assert.throws(() => photoFiles('page', 640, height), /El alto del archivo debe ser un número entero mayor que cero/, String(height));
  }
});

// Las cajas de la foto medidas en Chromium (el <img> menos su relleno), escritas aquí a mano desde las hojas de estilo:
// L es el ancho de la página, la ventana de `width` px menos su barra de desplazamiento de `scrollbar` px.
function cardBox(place, width, scrollbar) {
  const L = width - scrollbar;
  const full = Math.min(L, 1440);                              // desde 1440 px de página la lámina ya no crece
  let w;
  // En celular el marco de la tarjeta mide 4:3 del ancho y nunca menos de 143 px (la fila de la etiqueta, la placa de
  // 76 px, el aire de abajo y el filete: responsive.css): la caja no baja de 127 px de alto, hasta 437 px de ventana.
  if (width <= 699) return [0.5 * L - 44, Math.max(0.375 * L - 37, 127)];
  if (width <= 1099) return [0.5 * L - 66, 0.375 * L - 57.5];
  // Tres por fila junto a la barra lateral (`card`) o cuatro sobre toda la lámina (`card-row`); el marco es de 4:3.
  if (width <= 1359) w = 0.25 * L - (place === 'card' ? 72 : 70);
  else w = 0.25 * full - (place === 'card' ? 260 / 3 : 85);
  return [w, 0.75 * w - 8];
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
  // Tarjeta de una lista (barra lateral, tres por fila): desde 1100, 25vw − 76.25 × 18.75vw − 65.19; desde 1360,
  // 25vw − 90.92 × 18.75vw − 76.19 hasta 1456, y la caja completa de 273.33 × 197 desde 1457.
  // Tarjeta de una fila de cuatro: desde 1100, 25vw − 74.25 × 18.75vw − 63.69; desde 1360, 25vw − 89.25 ×
  // 18.75vw − 74.94 hasta 1456, y 275 × 198.25 desde 1457.
  // Hasta 1099 las dos son iguales, y hasta 437 px la caja mide 127 de alto: 127 × 1 = 127, 127 × 0.5 = 63.5 y
  // 127 × 0.2067 = 26.25. 3:2 y 1000 × 189 son más anchas que la caja en todos los rangos.
  const expected = {
    card: [
      '(max-width: 437px) calc(50vw - 44px), (max-width: 699px) calc(50vw - 44px), (max-width: 1099px) calc(50vw - 74.5px), (max-width: 1359px) calc(25vw - 76.3px), (max-width: 1456px) calc(25vw - 91px), 273.3px',
      '(max-width: 437px) calc(50vw - 44px), (max-width: 699px) calc(50vw - 44px), (max-width: 1099px) calc(50vw - 74.5px), (max-width: 1359px) calc(25vw - 76.3px), (max-width: 1456px) calc(25vw - 91px), 273.3px',
      '(max-width: 426px) calc(50vw - 44px), (max-width: 437px) 169.3px, (max-width: 699px) calc(50vw - 49.4px), (max-width: 1099px) calc(50vw - 85.2px), (max-width: 1359px) calc(25vw - 87px), (max-width: 1456px) calc(25vw - 101.6px), 262.6px',
      '(max-width: 342px) calc(50vw - 44px), (max-width: 437px) 127px, (max-width: 699px) calc(37.5vw - 37px), (max-width: 1099px) calc(37.5vw - 63.9px), (max-width: 1359px) calc(18.75vw - 65.2px), (max-width: 1456px) calc(18.75vw - 76.2px), 197px',
      '(max-width: 437px) 63.5px, (max-width: 699px) calc(18.75vw - 18.5px), (max-width: 1099px) calc(18.75vw - 32px), (max-width: 1359px) calc(9.37vw - 32.6px), (max-width: 1456px) calc(9.37vw - 38.1px), 98.5px',
      '(max-width: 437px) 26.2px, (max-width: 699px) calc(7.75vw - 7.7px), (max-width: 1099px) calc(7.75vw - 13.3px), (max-width: 1359px) calc(3.87vw - 13.5px), (max-width: 1456px) calc(3.87vw - 15.8px), 40.7px',
    ],
    'card-row': [
      '(max-width: 437px) calc(50vw - 44px), (max-width: 699px) calc(50vw - 44px), (max-width: 1099px) calc(50vw - 74.5px), (max-width: 1359px) calc(25vw - 74.3px), (max-width: 1456px) calc(25vw - 89.3px), 275px',
      '(max-width: 437px) calc(50vw - 44px), (max-width: 699px) calc(50vw - 44px), (max-width: 1099px) calc(50vw - 74.5px), (max-width: 1359px) calc(25vw - 74.3px), (max-width: 1456px) calc(25vw - 89.3px), 275px',
      '(max-width: 426px) calc(50vw - 44px), (max-width: 437px) 169.3px, (max-width: 699px) calc(50vw - 49.4px), (max-width: 1099px) calc(50vw - 85.2px), (max-width: 1359px) calc(25vw - 85px), (max-width: 1456px) calc(25vw - 100px), 264.3px',
      '(max-width: 342px) calc(50vw - 44px), (max-width: 437px) 127px, (max-width: 699px) calc(37.5vw - 37px), (max-width: 1099px) calc(37.5vw - 63.9px), (max-width: 1359px) calc(18.75vw - 63.7px), (max-width: 1456px) calc(18.75vw - 75px), 198.2px',
      '(max-width: 437px) 63.5px, (max-width: 699px) calc(18.75vw - 18.5px), (max-width: 1099px) calc(18.75vw - 32px), (max-width: 1359px) calc(9.37vw - 31.9px), (max-width: 1456px) calc(9.37vw - 37.5px), 99.1px',
      '(max-width: 437px) 26.2px, (max-width: 699px) calc(7.75vw - 7.7px), (max-width: 1099px) calc(7.75vw - 13.3px), (max-width: 1359px) calc(3.87vw - 13.2px), (max-width: 1456px) calc(3.87vw - 15.5px), 40.9px',
    ],
  };
  for (const [place, list] of Object.entries(expected)) {
    CARD_RATIOS.forEach(([name, ratio], index) => assert.equal(photoSizes(place, ratio), list[index], `${place}, ${name}`));
  }
});

test('una foto cuya proporción cae entre la de la caja al principio y al final de un rango lo parte donde se igualan', () => {
  // 1.2: hasta 437 px la caja de la tarjeta mide 127 de alto y la limita el ancho mientras 50vw − 44 es menor que
  // 127 × 1.2 = 152.4 (hasta 392.8 px); después, el alto.
  assert.equal(photoSizes('card', 1.2), '(max-width: 392px) calc(50vw - 44px), (max-width: 437px) 152.4px, (max-width: 699px) calc(45vw - 44.4px), (max-width: 1099px) calc(45vw - 76.7px), (max-width: 1359px) calc(22.5vw - 78.3px), (max-width: 1456px) calc(22.5vw - 91.5px), 236.4px');
  // 1.374: de 438 a 699 la caja pasa de 1.376 a 1.357: la limita el alto hasta que 50vw − 44 = 1.374 × (37.5vw − 37), a
  // 448.8 px, y el ancho después. En tableta pasa de 1.385 a 1.364: igual, con el corte a 869.7 px.
  assert.equal(photoSizes('card-row', 1.374), '(max-width: 436px) calc(50vw - 44px), (max-width: 437px) 174.4px, (max-width: 448px) calc(51.52vw - 50.9px), (max-width: 699px) calc(50vw - 44px), (max-width: 869px) calc(51.52vw - 87.8px), (max-width: 1099px) calc(50vw - 74.5px), (max-width: 1359px) calc(25.76vw - 87.6px), (max-width: 1456px) calc(25.76vw - 103px), 272.3px');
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
  if (width <= 699) return [L - 80, (2 * L) / 3 - 152 / 3];
  if (width <= 1099) return [L - 96, Math.min(Math.max(200, 0.34 * width), 300) - 40];
  if (width <= 1359) return [(7 * L) / 12 - 362 / 3, 0.4375 * L - 102.5];
  return [(7 * Math.min(L, 1440)) / 12 - 446 / 3, 0.4375 * Math.min(L, 1440) - 123.5];
}

test('ficha: `sizes` exacto de seis proporciones, escrito a mano desde las cajas medidas', () => {
  // 3:2: todo el ancho en celular (más ancha que 1.490); el alto en tableta (51vw − 60; 259.88 × 1.5 = 389.82); todo el
  // ancho desde 1100 (la caja, de 1.376 a 1.365). 1:2: 33.33vw − 25.33; 17vw − 20; 129.94; 21.875vw − 54.98;
  // 21.875vw − 65.48; 253.24. 124 × 600 (0.2067): 13.78vw − 10.47; 7.027vw − 8.27; 53.71; 9.042vw − 22.72;
  // 9.042vw − 27.07; 104.67.
  const expected = [
    '(max-width: 699px) calc(100vw - 80px), (max-width: 881px) calc(100vw - 113px), (max-width: 1099px) calc(100vw - 113px), (max-width: 1359px) calc(58.33vw - 130.6px), (max-width: 1456px) calc(58.33vw - 158.6px), 691.3px',
    '(max-width: 699px) calc(100vw - 80px), (max-width: 881px) calc(51vw - 60px), (max-width: 1099px) 389.8px, (max-width: 1359px) calc(58.33vw - 130.6px), (max-width: 1456px) calc(58.33vw - 158.6px), 691.3px',
    '(max-width: 699px) calc(88.88vw - 67.6px), (max-width: 881px) calc(45.33vw - 53.4px), (max-width: 1099px) 346.5px, (max-width: 1359px) calc(58.33vw - 146.7px), (max-width: 1456px) calc(58.33vw - 174.7px), 675.3px',
    '(max-width: 699px) calc(66.66vw - 50.7px), (max-width: 881px) calc(34vw - 40px), (max-width: 1099px) 259.8px, (max-width: 1359px) calc(43.75vw - 110px), (max-width: 1456px) calc(43.75vw - 131px), 506.4px',
    '(max-width: 699px) calc(33.33vw - 25.4px), (max-width: 881px) calc(17vw - 20px), (max-width: 1099px) 129.9px, (max-width: 1359px) calc(21.87vw - 55px), (max-width: 1456px) calc(21.87vw - 65.5px), 253.2px',
    '(max-width: 699px) calc(13.77vw - 10.5px), (max-width: 881px) calc(7.02vw - 8.3px), (max-width: 1099px) 53.7px, (max-width: 1359px) calc(9.04vw - 22.8px), (max-width: 1456px) calc(9.04vw - 27.1px), 104.6px',
  ];
  CARD_RATIOS.forEach(([name, ratio], index) => assert.equal(photoSizes('page', ratio), expected[index], name));
});

test('ficha: una proporción entre la de la caja al principio y al final de un rango lo parte donde se igualan', () => {
  // 3.2: de 882 a 1099 la caja pasa de 2.99 a 3.79: la limita el ancho hasta V − 113 = 259.88 × 3.2 = 831.62, a 944.6 px.
  assert.equal(photoSizes('page', 3.2), '(max-width: 699px) calc(100vw - 80px), (max-width: 881px) calc(100vw - 113px), (max-width: 944px) calc(100vw - 113px), (max-width: 1099px) 831.6px, (max-width: 1359px) calc(58.33vw - 130.6px), (max-width: 1456px) calc(58.33vw - 158.6px), 691.3px');
  // 1.48: en celular la caja pasa de 1.475 a 1.490: todo el ancho hasta 375 px y el alto después (arriba).
  // 1.53: más ancha que la caja desde 1100 px y en celular; en tableta la limita el alto (52.02vw − 61.2; 397.6).
  assert.equal(photoSizes('page', 1.53), '(max-width: 699px) calc(100vw - 80px), (max-width: 881px) calc(52.02vw - 61.2px), (max-width: 1099px) 397.6px, (max-width: 1359px) calc(58.33vw - 130.6px), (max-width: 1456px) calc(58.33vw - 158.6px), 691.3px');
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
