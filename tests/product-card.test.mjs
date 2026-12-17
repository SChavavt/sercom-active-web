// Los campos de la tarjeta de un producto (src/lib/product-card.mjs): lo que imprime ProductCard al compilar y lo que la
// búsqueda del catálogo escribe en la tarjeta de un resultado. Los productos son sintéticos de prueba. Los mensajes
// esperados se escriben aquí línea por línea, no con la función que se prueba.
import test from 'node:test';
import assert from 'node:assert/strict';
import { messageOf } from '../src/lib/contact-core.mjs';
import { contactLinks, messages } from '../src/lib/contact.mjs';
import { cardFields, cardProduct, photoAttributes } from '../src/lib/product-card.mjs';
import { photoSizes } from '../src/lib/photo-sizes.mjs';

const context = { whatsapp: contactLinks.general().whatsapp, opening: messages.general() };
const opening = messages.general();
const product = (fields = {}) => ({
  id: 'guante-sintetico-de-prueba', url: '/productos/guante-sintetico-de-prueba/', name: 'Guante sintético de prueba', code: 'SP-1',
  brandId: 'marca-alfa', brandName: 'Marca Alfa', categoryIds: ['manos'], categoryNames: ['Protección de manos'],
  variants: [], photo: null, isExample: false, ...fields,
});
const files = ['/_astro/guante.A1_b2.webp', '/_astro/guante.A1_c3.webp'];
const message = (...lines) => lines.join('\n');

test('una tarjeta sin foto: el pictograma de su primera categoría, la categoría, el nombre, la marca y el código, y sus dos acciones', () => {
  const fields = cardFields(product(), context);
  assert.equal(fields.name, 'Guante sintético de prueba');
  assert.equal(fields.brandName, 'Marca Alfa');
  assert.equal(fields.code, 'SP-1');
  assert.equal(fields.category, 'Protección de manos');
  assert.equal(fields.plate, 'manos');
  assert.equal(fields.example, false);
  assert.equal(fields.photo, null);
  assert.deepEqual(fields.sheet, { href: '/productos/guante-sintetico-de-prueba/', label: 'Ver ficha: Guante sintético de prueba' });
  assert.equal(fields.quote.label, 'Cotizar: Guante sintético de prueba');
  // Sin dirección pública del sitio: el mensaje no lleva «Enlace» y el navegador la agrega con la ruta de la ficha.
  assert.equal(fields.quote.pageLink, '/productos/guante-sintetico-de-prueba/');
  assert.ok(fields.quote.href.startsWith(`${contactLinks.general().whatsapp}`.split('?')[0]));
  assert.equal(messageOf(fields.quote.href), message(
    opening,
    'Producto: Marca Alfa SP-1 (Guante sintético de prueba)',
    'Variante (talla o color): ',
    'Cantidad y unidad: ',
    'Entrega en (ciudad o código postal): ',
    'Fecha requerida: ',
    'También necesito: ',
  ));
});

test('con la dirección pública del sitio el mensaje lleva «Enlace» y el navegador ya no la agrega', () => {
  const fields = cardFields(product(), { ...context, site: 'https://sitio.example' });
  assert.equal(fields.quote.pageLink, undefined);
  assert.equal(messageOf(fields.quote.href), message(
    opening,
    'Producto: Marca Alfa SP-1 (Guante sintético de prueba)',
    'Variante (talla o color): ',
    'Cantidad y unidad: ',
    'Enlace: https://sitio.example/productos/guante-sintetico-de-prueba/',
    'Entrega en (ciudad o código postal): ',
    'Fecha requerida: ',
    'También necesito: ',
  ));
});

test('sin código propio: la tarjeta lleva la marca sola y el mensaje dice «Marca (Nombre)»', () => {
  const fields = cardFields(product({ code: '' }), context);
  assert.equal(fields.code, '');
  assert.match(messageOf(fields.quote.href), /^Producto: Marca Alfa \(Guante sintético de prueba\)$/m);
});

test('con una sola variante el mensaje la nombra; con varias, la deja para el visitante', () => {
  const one = cardFields(product({ variants: [{ code: 'SP-1-8', label: 'Talla 8' }] }), context);
  assert.match(messageOf(one.quote.href), /^Variante \(talla o color\): Talla 8 \(SP-1-8\)$/m);
  const two = cardFields(product({ variants: [{ code: 'SP-1-8', label: 'Talla 8' }, { code: '', label: 'Talla 9' }] }), context);
  assert.match(messageOf(two.quote.href), /^Variante \(talla o color\): $/m);
});

test('con varias categorías la tarjeta muestra la primera y su pictograma; sin ninguna, nada', () => {
  const fields = cardFields(product({ categoryIds: ['soldadura', 'manos'], categoryNames: ['Soldadura', 'Protección de manos'] }), context);
  assert.equal(fields.category, 'Soldadura');
  assert.equal(fields.plate, 'soldadura');
  const none = cardFields(product({ categoryIds: [], categoryNames: [] }), context);
  assert.equal(none.category, '');
  assert.equal(none.plate, '');
});

test('un ejemplo de la vista previa lleva la etiqueta', () => {
  assert.equal(cardFields(product({ isExample: true, brandId: null, brandName: 'Marca Sintética' }), context).example, true);
});

test('la foto de un archivo: src el más ancho, srcset con cada ancho, sizes del lugar y las medidas del original', () => {
  const photo = { width: 1000, height: 800, alt: 'Guante sintético visto de frente', files };
  const fields = cardFields(product({ photo }), context);
  assert.deepEqual(fields.photo, {
    url: false,
    src: files[1],
    srcset: `${files[0]} 320w, ${files[1]} 640w`,
    sizes: photoSizes('card', 1000 / 800),
    width: 1000,
    height: 800,
    alt: 'Guante sintético visto de frente',
  });
  // Una foto de 400 px: sus dos archivos son de 320 y 400.
  assert.equal(photoAttributes({ width: 400, height: 600, alt: 'Bota', files }, 'card').srcset, `${files[0]} 320w, ${files[1]} 400w`);
  // En una fila de cuatro, los mismos archivos con otro sizes.
  assert.equal(photoAttributes(photo, 'card-row').sizes, photoSizes('card-row', 1000 / 800));
  // Un archivo de menos no se dibuja a medias.
  assert.throws(() => photoAttributes({ width: 1000, height: 800, alt: 'Guante', files: [files[0]] }, 'card'), RangeError);
});

test('la foto por dirección: la dirección, las medidas declaradas y el texto alternativo', () => {
  const photo = { width: 900, height: 600, alt: 'Lente sintético', url: 'https://fabricante.example/lente.jpg' };
  assert.deepEqual(cardFields(product({ photo }), context).photo, { url: true, src: photo.url, width: 900, height: 600, alt: 'Lente sintético' });
});

test('cardProduct toma de la forma pública solo lo que lleva la tarjeta', () => {
  const card = cardProduct({
    ...product(), image: { file: 'guante.jpg', alt: 'Guante' }, summary: 'Resumen', characteristics: ['Una'], saleUnit: 'par',
    variants: [{ id: 'talla-8', code: 'SP-1-8', label: 'Talla 8' }], documents: [], standards: [], specifications: [],
  }, null);
  assert.deepEqual(Object.keys(card).sort(), ['brandId', 'brandName', 'categoryIds', 'categoryNames', 'code', 'id', 'isExample', 'name', 'photo', 'url', 'variants']);
  assert.deepEqual(card.variants, [{ code: 'SP-1-8', label: 'Talla 8' }]);
});
