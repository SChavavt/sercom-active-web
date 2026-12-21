import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { altOf, checkPhotoPages, convertPhoto, imageFor, mainPhotoFor, photoJobFor, photoTakenDown, sha256Of, unusedMainPhotos } from '../scripts/importar/fotos.mjs';
import { transformRows } from '../scripts/importar/transformar.mjs';
import { checkProductPhotos } from '../scripts/product-photos.mjs';
import { makeTree, readJson, removeTree } from './helpers.mjs';

// La foto de una ficha importada (scripts/importar/fotos.mjs). Las fotos se hacen dentro de la prueba con sharp: una
// en CMYK, una con transparencia, una animada, una chica y una cortada.
const catalog = await readJson('src/data/catalog.json');
const registry = await readJson('research/Sercom_Active_Fuentes_Catalogos.json');
const brands = await readJson('src/data/brands.json');
const SITE = 'https://www.goldeneagle.com.mx';

const solid = (width, height, background = '#336699', channels = 3) => sharp({ create: { width, height, channels, background } });
const jpeg = (width, height) => solid(width, height).jpeg().toBuffer();

test('una foto se escribe en WebP, a 1000 px como máximo por su lado más largo y nunca agrandada', async () => {
  const big = await convertPhoto(await jpeg(2400, 1200));
  assert.deepEqual([big.width, big.height], [1000, 500]);
  const meta = await sharp(big.data).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height, meta.space], ['webp', 1000, 500, 'srgb']);
  const small = await convertPhoto(await jpeg(600, 400));
  assert.deepEqual([small.width, small.height], [600, 400]);
});

test('una foto en CMYK se convierte a sRGB; la transparencia se conserva; de una animación, el primer cuadro', async () => {
  const cmyk = await solid(500, 420).toColourspace('cmyk').jpeg().toBuffer();
  assert.equal((await sharp(cmyk).metadata()).space, 'cmyk');
  const fromCmyk = await convertPhoto(cmyk);
  assert.equal((await sharp(fromCmyk.data).metadata()).space, 'srgb');

  const transparent = await solid(500, 500, { r: 0, g: 0, b: 0, alpha: 0 }, 4).png().toBuffer();
  const fromTransparent = await convertPhoto(transparent);
  assert.equal((await sharp(fromTransparent.data).metadata()).hasAlpha, true);

  const frames = await Promise.all(['#ff0000', '#0000ff'].map(color => solid(500, 420, color).png().toBuffer()));
  const animated = await sharp(frames, { join: { animated: true } }).gif().toBuffer();
  assert.equal((await sharp(animated).metadata()).pages, 2);
  const still = await convertPhoto(animated);
  const meta = await sharp(still.data).metadata();
  assert.equal(meta.pages ?? 1, 1);
  assert.deepEqual([meta.width, meta.height], [500, 420]);
  const { data } = await sharp(still.data).raw().toBuffer({ resolveWithObject: true });
  assert.ok(data[0] > 200 && data[2] < 50, 'el primer cuadro es el rojo');
});

test('una foto chica, una que no se decodifica entera o una de relleno no se usa', async () => {
  assert.deepEqual(await convertPhoto(await jpeg(399, 300)), { problem: 'menos de 400 px por su lado más largo' });
  assert.ok('data' in await convertPhoto(await jpeg(400, 300)));
  const whole = await jpeg(800, 600);
  assert.deepEqual(await convertPhoto(whole.subarray(0, Math.floor(whole.length / 2))), { problem: 'la imagen no se decodifica entera' });
  assert.deepEqual(await convertPhoto(Buffer.from('no es una imagen')), { problem: 'el archivo no es una imagen que se pueda leer' });
  assert.deepEqual(await convertPhoto(whole, [sha256Of(whole)]), { problem: 'foto de relleno (configuración)' });
});

test('la misma foto da los mismos bytes, y lo que se escribe pasa la revisión de fotos del validador', async () => {
  const input = await solid(1600, 1200, { r: 10, g: 200, b: 90, alpha: 0.5 }, 4).png().toBuffer();
  const first = await convertPhoto(input);
  const second = await convertPhoto(Buffer.from(input));
  assert.equal(sha256Of(first.data), sha256Of(second.data));
  const folder = await makeTree({});
  try {
    const record = { id: 'golden-eagle-sin-1', name: 'Guante sintético SIN-1', status: 'approved', source: { url: `${SITE}/p/1` } };
    await writeFile(join(folder, 'golden-eagle-sin-1.webp'), first.data);
    assert.deepEqual(await checkProductPhotos({ products: [{ ...record, image: imageFor(record) }] }, folder), []);
  } finally {
    await removeTree(folder);
  }
});

test('el texto alternativo es el nombre, cortado en 160 caracteres donde termina una palabra', () => {
  const at160 = `${'Palabra '.repeat(19)}Palabras`.slice(0, 160);
  assert.equal(at160.length, 160);
  assert.equal(altOf(at160), at160);
  const long = `${'Palabra '.repeat(20)}final`;
  assert.equal(altOf(long), 'Palabra '.repeat(20).trimEnd());
  assert.equal(altOf(long).length, 159);
  assert.equal(altOf('P'.repeat(170)), 'P'.repeat(160));
  const record = { id: 'golden-eagle-sin-1', name: 'Guante SIN-1', source: { url: `${SITE}/p/1` } };
  assert.deepEqual(imageFor(record), { file: 'golden-eagle-sin-1.webp', alt: 'Guante SIN-1', sourceUrl: `${SITE}/p/1`, usageConfirmed: true });
});

test('solo la foto principal bajada, y no una de relleno por su dirección', () => {
  const record = { id: 'golden-eagle-sin-1' };
  assert.deepEqual(photoJobFor({ images: [{ role: 'gallery', file: 'imagenes/a.jpg' }] }, record, {}), { reason: 'sin foto principal bajada' });
  assert.deepEqual(photoJobFor({ images: [{ role: 'main', url: `${SITE}/sin-foto.png`, file: 'imagenes/a.png' }] }, record, { placeholderPhotos: [`${SITE}/sin-foto.png`] }), { reason: 'foto de relleno (configuración)' });
  assert.deepEqual(photoJobFor({ images: [{ role: 'main', url: `${SITE}/a.jpg`, file: 'imagenes/a.jpg' }] }, record, {}), { job: { id: 'golden-eagle-sin-1', file: 'imagenes/a.jpg', url: `${SITE}/a.jpg` } });
});

test('una foto de relleno también por el sha256 que la descarga dice de ella; withoutPhoto deja sin foto un producto por su código o su página', () => {
  const record = { id: 'golden-eagle-sin-1', model: 'SIN-1', source: { url: `${SITE}/p/1#arriba` } };
  const declared = 'e'.repeat(64);
  const main = { role: 'main', url: `${SITE}/a.jpg`, file: 'imagenes/a.jpg', sha256: declared };
  // El campo sha256 de la foto en productos.jsonl, aunque no sea el de los bytes del archivo: la foto no se convierte.
  assert.deepEqual(photoJobFor({ images: [main] }, record, { placeholderPhotos: [declared] }), { reason: 'foto de relleno (configuración)' });
  assert.deepEqual(photoJobFor({ images: [{ ...main, sha256: declared.toUpperCase() }] }, record, { placeholderPhotos: [declared] }), { reason: 'foto de relleno (configuración)' });
  // Otro sha256 no la toca.
  assert.deepEqual(photoJobFor({ images: [main] }, record, { placeholderPhotos: ['f'.repeat(64)] }), { job: { id: 'golden-eagle-sin-1', file: 'imagenes/a.jpg', url: `${SITE}/a.jpg` } });
  // withoutPhoto por código (sin mayúsculas ni guiones, como el catálogo compara modelos) o por página (sin fragmento ni
  // diagonal final).
  const reason = { reason: 'la configuración la deja sin foto (withoutPhoto)' };
  for (const entry of [{ model: 'SIN-1' }, { model: 'sin1' }, { url: `${SITE}/p/1/` }]) {
    assert.deepEqual(photoJobFor({ images: [main] }, record, { withoutPhoto: [{ ...entry, reason: 'Motivo sintético.' }] }), reason, JSON.stringify(entry));
  }
  for (const entry of [{ model: 'SIN-10' }, { url: `${SITE}/p/2` }]) {
    assert.ok(photoJobFor({ images: [main] }, record, { withoutPhoto: [{ ...entry, reason: 'Motivo sintético.' }] }).job, JSON.stringify(entry));
  }
  // Sin código, solo por su página.
  assert.deepEqual(photoJobFor({ images: [main] }, { id: 'x', source: { url: `${SITE}/p/7` } }, { withoutPhoto: [{ url: `${SITE}/p/7`, reason: 'Motivo sintético.' }] }), reason);
});

test('mainPhotos da otra foto del producto como la principal, por su código o su página; withoutPhoto gana; una entrada que no encuentra nada se nombra', () => {
  const record = { id: 'golden-eagle-sin-1', model: 'SIN-1', source: { url: `${SITE}/p/1#arriba` } };
  const chosen = { file: 'fotos-agregadas/sin-1.jpg', photoUrl: `${SITE}/grande/sin-1.jpg`, reason: 'Su foto principal mide 300 px.' };
  const job = { job: { id: 'golden-eagle-sin-1', file: 'fotos-agregadas/sin-1.jpg', url: `${SITE}/grande/sin-1.jpg` } };
  const small = { role: 'main', url: `${SITE}/a.jpg`, file: 'imagenes/a.jpg' };
  // Por código (como el catálogo compara modelos) o por página (sin fragmento ni diagonal final); con foto principal
  // bajada o sin ella, y aunque la principal sea de relleno: la dada es otra foto.
  for (const entry of [{ model: 'SIN-1' }, { model: 'sin1' }, { url: `${SITE}/p/1/` }]) {
    const settings = { mainPhotos: [{ ...entry, ...chosen }] };
    assert.deepEqual(photoJobFor({ images: [small] }, record, settings), job, JSON.stringify(entry));
    assert.deepEqual(photoJobFor({ images: [] }, record, settings), job, JSON.stringify(entry));
    assert.deepEqual(photoJobFor({ images: [small] }, record, { ...settings, placeholderPhotos: [`${SITE}/a.jpg`] }), job, JSON.stringify(entry));
    assert.ok(mainPhotoFor(record, settings), JSON.stringify(entry));
  }
  // Otro código u otra página no lo tocan.
  for (const entry of [{ model: 'SIN-10' }, { url: `${SITE}/p/2` }]) {
    assert.deepEqual(photoJobFor({ images: [small] }, record, { mainPhotos: [{ ...entry, ...chosen }] }), { job: { id: 'golden-eagle-sin-1', file: 'imagenes/a.jpg', url: `${SITE}/a.jpg` } });
  }
  // withoutPhoto gana: el producto va sin foto.
  assert.deepEqual(photoJobFor({ images: [small] }, record, { mainPhotos: [{ model: 'SIN-1', ...chosen }], withoutPhoto: [{ model: 'SIN-1', reason: 'Motivo sintético.' }] }), { reason: 'la configuración la deja sin foto (withoutPhoto)' });
  // Lo que la página publica se mira sin la foto dada: una página sin foto, con una foto dada y en withoutPhoto, no
  // cuenta como una foto quitada.
  assert.equal(photoTakenDown({ images: [] }, record, { mainPhotos: [{ model: 'SIN-1', ...chosen }], withoutPhoto: [{ model: 'SIN-1', reason: 'Motivo sintético.' }] }), false);
  // Una entrada que no nombra ninguna página leída ni ficha de antes.
  const named = [{ model: 'SIN-1', url: `${SITE}/p/1` }, { url: `${SITE}/p/3` }];
  const unused = { url: `${SITE}/p/9`, ...chosen };
  assert.deepEqual(unusedMainPhotos({ mainPhotos: [{ model: 'SIN-1', ...chosen }, { url: `${SITE}/p/3/`, ...chosen }, unused] }, named), [unused]);
});

test('el servidor de la página de la foto tiene que ser un sitio de la marca en el registro, antes de convertir nada', () => {
  assert.deepEqual(checkPhotoPages([{ id: 'a', brandId: 'golden-eagle', url: `${SITE}/producto/?producto=1` }], registry), { hosts: [], hidden: new Set() });
  assert.deepEqual(checkPhotoPages([{ id: 'a', brandId: 'golden-eagle', url: 'https://fabricante-sintetico.invalid/p/1' }], registry).hosts, ['fabricante-sintetico.invalid']);
  const result = transformRows({
    brand: { id: 'golden-eagle', name: 'Golden Eagle' }, registry, brands,
    rows: [{
      url: 'https://fabricante-sintetico.invalid/p/1', fetchedAt: '2026-11-20T10:00:00Z', status: 200, title: 'Guante sintético', codes: [{ label: 'Código', value: 'SIN-1' }],
      categories: ['Guantes sintéticos'], images: [{ role: 'main', file: 'imagenes/a.jpg' }],
    }],
    module: { settings: { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } } } },
    handWritten: { schemaVersion: 1, categories: catalog.categories, products: [] },
  });
  assert.deepEqual(result.stops, ['Las fotos de Golden Eagle vienen de fabricante-sintetico.invalid, que no es un sitio de Golden Eagle en el registro de investigación. Agrega ese sitio a la marca en research/Sercom_Active_Fuentes_Catalogos.json, con su verificación, y vuelve a correr la orden.']);
});
