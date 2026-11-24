import test from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_FORMAT, PHOTO_WIDTHS, photoImageOptions, photoSizes, photoWidths } from '../src/lib/photo-sizes.mjs';

// Medidas de la foto de un producto (src/lib/photo-sizes.mjs): los anchos de sus archivos y `sizes`, el ancho que ocupa
// contenida en el marco de la tarjeta y de la ficha. Lo esperado está escrito a mano: los anchos acordados y, para
// `sizes`, las medidas de los marcos que dice el módulo.

test('tarjeta: una foto de 4:3 llena el marco; una cuadrada y una alta ocupan el alto por su proporción; una ancha, todo el ancho', () => {
  // 4:3: el marco entero (la mitad de la pantalla en celular, 47 % × (4/3)/(16/10) en tableta, 242 × 4/3 en computadora).
  assert.equal(photoSizes('card', 4 / 3), '(max-width: 699px) 50vw, (max-width: 1099px) 39.2vw, 323px');
  // 1:1: 50 × 3/4 = 37.5; 47 × 1/1.6 = 29.375; el alto del marco de computadora, 242.
  assert.equal(photoSizes('card', 1), '(max-width: 699px) 37.5vw, (max-width: 1099px) 29.4vw, 242px');
  // 0.6: 50 × 0.45 = 22.5; 47 × 0.375 = 17.625; 242 × 0.6 = 145.2.
  assert.equal(photoSizes('card', 0.6), '(max-width: 699px) 22.5vw, (max-width: 1099px) 17.6vw, 145px');
  // 2:1 y más ancha: todo el ancho en los tres.
  assert.equal(photoSizes('card', 2), '(max-width: 699px) 50vw, (max-width: 1099px) 47vw, 323px');
  assert.equal(photoSizes('card', 1000 / 189), '(max-width: 699px) 50vw, (max-width: 1099px) 47vw, 323px');
});

test('ficha: en celular, todo el ancho desde la proporción 1.3 y el alto del marco de 4:3 por la proporción en una más alta', () => {
  // 4:3: todo el ancho en celular; en tableta 260 × 4/3 = 346.7; en computadora 470 × 4/3 = 626.7.
  assert.equal(photoSizes('page', 4 / 3), '(max-width: 699px) calc(100vw - 40px), (max-width: 1099px) 347px, 627px');
  assert.equal(photoSizes('page', 1.3), '(max-width: 699px) calc(100vw - 40px), (max-width: 1099px) 338px, 611px');
  // 1.28: 75 × 1.28 = 96 y 24 × 1.28 = 30.72.
  assert.equal(photoSizes('page', 1.28), '(max-width: 699px) calc(96vw - 30.7px), (max-width: 1099px) 333px, 602px');
  assert.equal(photoSizes('page', 1), '(max-width: 699px) calc(75vw - 24px), (max-width: 1099px) 260px, 470px');
  // 0.6: 75 × 0.6 = 45 y 24 × 0.6 = 14.4; 260 × 0.6 = 156; 470 × 0.6 = 282.
  assert.equal(photoSizes('page', 0.6), '(max-width: 699px) calc(45vw - 14.4px), (max-width: 1099px) 156px, 282px');
  // Muy ancha: el ancho del contenido del marco de tableta (1049) y de computadora (690).
  assert.equal(photoSizes('page', 1000 / 189), '(max-width: 699px) calc(100vw - 40px), (max-width: 1099px) 1049px, 690px');
});

test('ninguna proporción da un ancho mayor que el marco, y una foto más ancha nunca ocupa menos', () => {
  const parts = sizes => sizes.split(', ').map(part => part.replace(/^\(max-width: \d+px\) /, ''));
  const number = text => Number(text.match(/[\d.]+/)[0]);
  let previous;
  for (let ratio = 0.1; ratio <= 8; ratio += 0.01) {
    const [cardPhone, cardTablet, cardDesktop] = parts(photoSizes('card', ratio));
    const [, pageTablet, pageDesktop] = parts(photoSizes('page', ratio));
    const current = [number(cardPhone), number(cardTablet), number(cardDesktop), number(pageTablet), number(pageDesktop)];
    assert.ok(current[0] <= 50 && current[1] <= 47 && current[2] <= 323 && current[3] <= 1049 && current[4] <= 690, `${ratio}: ${current}`);
    if (previous) assert.ok(current.every((value, index) => value >= previous[index]), `${ratio}: ${current} después de ${previous}`);
    previous = current;
  }
});

test('un lugar o una proporción que no son válidos se rechazan con un mensaje', () => {
  assert.throws(() => photoSizes('lista', 1), /El lugar de la foto es «card» o «page»; se recibió «lista»/);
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

test('lo que se pide a getImage: WebP, la lista del lugar y, como ancho de src, el mayor de la lista', () => {
  assert.deepEqual(photoImageOptions('card', 1200), { format: 'webp', widths: [320, 640], width: 640 });
  assert.deepEqual(photoImageOptions('page', 1200), { format: 'webp', widths: [320, 640, 1000], width: 1000 });
  assert.deepEqual(photoImageOptions('page', 700), { format: 'webp', widths: [320, 640, 700], width: 700 });
  assert.deepEqual(photoImageOptions('card', 400), { format: 'webp', widths: [320, 400], width: 400 });
  assert.deepEqual(photoImageOptions('card', 124), { format: 'webp', widths: [124], width: 124 });
});

test('un ancho de archivo o un lugar que no son válidos se rechazan con un mensaje', () => {
  for (const width of [0, -320, 320.5, Number.NaN, '640']) {
    assert.throws(() => photoWidths('page', width), /El ancho del archivo debe ser un número entero mayor que cero/, String(width));
  }
  assert.throws(() => photoWidths('ficha', 640), /El lugar de la foto es «card» o «page»; se recibió «ficha»/);
  assert.throws(() => photoImageOptions('tarjeta', 640), /El lugar de la foto es «card» o «page»; se recibió «tarjeta»/);
});
