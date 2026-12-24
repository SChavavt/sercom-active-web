// El índice del catálogo (src/lib/catalog-index.mjs): lo que arma la compilación con los productos públicos y lo que
// lee el navegador. Los productos son sintéticos de prueba; nunca se importan en el sitio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalogIndex, CATALOG_INDEX_VERSION, parseCatalogIndex } from '../src/lib/catalog-index.mjs';

const file = name => `/_astro/${name}.Abc123_Z1x2y3.webp`;
// La forma de la tarjeta (`cardProduct`), escrita a mano.
const products = [
  {
    id: 'guante-sintetico-de-prueba', url: '/productos/guante-sintetico-de-prueba/', name: 'Guante sintético de prueba', code: 'SP-1',
    brandId: 'marca-alfa', brandName: 'Marca Alfa', categoryIds: ['manos', 'soldadura'], categoryNames: ['Protección de manos', 'Soldadura'],
    variants: [{ code: 'SP-1-8', label: 'Talla 8' }, { code: '', label: 'Talla 9' }], keywords: ['nitrilo', 'en388', 'guante!'],
    photo: { width: 1000, height: 800, alt: 'Guante sintético visto de frente', files: [file('a-320'), file('a-640')] }, isExample: false,
  },
  {
    id: 'casco-sintetico-de-prueba', url: '/productos/casco-sintetico-de-prueba/', name: 'Casco sintético de prueba', code: '',
    brandId: 'marca-beta', brandName: 'Marca Beta', categoryIds: ['cabeza'], categoryNames: ['Protección de cabeza'],
    variants: [], photo: null, isExample: false,
  },
  {
    id: 'bota-sintetica-de-prueba', url: '/productos/bota-sintetica-de-prueba/', name: 'Bota sintética de prueba', code: 'SP-3',
    brandId: 'marca-alfa', brandName: 'Marca Alfa', categoryIds: ['calzado'], categoryNames: ['Calzado industrial'],
    variants: [{ code: 'SP-3-27', label: 'Talla 27' }], keywords: ['nitrilo'],
    photo: { width: 400, height: 600, alt: 'Bota sintética de perfil', files: [file('b-320'), file('b-400')] }, isExample: false,
  },
  {
    id: 'lente-sintetico-de-prueba', url: '/productos/lente-sintetico-de-prueba/', name: 'Lente sintético de prueba', code: 'SP-4',
    brandId: 'marca-beta', brandName: 'Marca Beta', categoryIds: ['ojos-y-cara'], categoryNames: ['Protección de ojos y cara'],
    variants: [], photo: { width: 900, height: 600, alt: 'Lente sintético', url: 'https://fabricante.example/lente.jpg' }, isExample: false,
  },
];
const example = {
  id: 'guante-sintetico-marcado', url: '/productos/guante-sintetico-marcado/', name: 'Guante sintético marcado', code: 'SP-5',
  brandId: null, brandName: 'Marca Sintética Ñandú', categoryIds: ['manos'], categoryNames: ['Protección de manos'],
  variants: [], photo: null, isExample: true,
};

const parsed = text => {
  const result = parseCatalogIndex(text);
  assert.equal(result.ok, true, result.ok ? '' : result.reason);
  return result.products;
};
const failure = (index, why) => {
  const result = parseCatalogIndex(typeof index === 'string' ? index : JSON.stringify(index));
  assert.equal(result.ok, false, `${why}: un índice dañado se leyó como bueno`);
  assert.equal(typeof result.reason, 'string');
  assert.ok(!('products' in result), `${why}: una falla no trae una lista más corta`);
  return result.reason;
};

test('el índice va y vuelve: cada producto llega con la forma de la tarjeta, en su orden', () => {
  const index = buildCatalogIndex(products);
  assert.equal(index.version, CATALOG_INDEX_VERSION);
  // Las palabras de la ficha vuelven en el orden de su tabla (de la más a la menos usada); quien no tiene, no las lleva.
  const read = parsed(JSON.stringify(index));
  assert.deepEqual(read.map(({ keywords, ...card }) => card), products.map(({ keywords, ...card }) => card));
  assert.deepEqual(read.map(item => item.keywords), [['nitrilo', 'en388', 'guante!'], undefined, ['nitrilo'], undefined]);
  assert.ok(!('keywords' in read[1]));
  // También sin productos: una lista vacía, no una falla.
  assert.deepEqual(parsed(JSON.stringify(buildCatalogIndex([]))), []);
});

test('el índice es compacto: una tabla de marcas, una de categorías y una de palabras, cada fila una vez, y cada producto las nombra por su posición', () => {
  const index = buildCatalogIndex(products);
  assert.deepEqual(Object.keys(index), ['version', 'brands', 'categories', 'words', 'products']);
  assert.deepEqual(index.brands, [['marca-alfa', 'Marca Alfa'], ['marca-beta', 'Marca Beta']]);
  assert.deepEqual(index.categories, [['manos', 'Protección de manos'], ['soldadura', 'Soldadura'], ['cabeza', 'Protección de cabeza'], ['calzado', 'Calzado industrial'], ['ojos-y-cara', 'Protección de ojos y cara']]);
  assert.deepEqual(index.words, ['nitrilo', 'en388', 'guante!']);
  assert.deepEqual(index.products[0], ['guante-sintetico-de-prueba', 'Guante sintético de prueba', 'SP-1', 0, [0, 1], [1000, 800, 'Guante sintético visto de frente', [file('a-320'), file('a-640')]], ['SP-1-8', 'Talla 8', '', 'Talla 9'], [0, 1, 2]]);
  assert.deepEqual(index.products[1], ['casco-sintetico-de-prueba', 'Casco sintético de prueba', '', 1, [2], 0, [], []]);
  assert.deepEqual(index.products[3][5], [900, 600, 'Lente sintético', 'https://fabricante.example/lente.jpg']);
  // Lo que el navegador calcula no va: ni la dirección de la ficha, ni el texto de búsqueda, ni el mensaje de «Cotizar».
  const text = JSON.stringify(index);
  assert.ok(!text.includes('/productos/'), 'la dirección de la ficha sale del id');
  assert.ok(!text.includes('talla 8 talla 9'), 'el texto de búsqueda no va en el índice');
  assert.ok(!/wa\.me|Cotizar|sizes|srcset/.test(text));
});

test('un ejemplo de la vista previa lleva un noveno campo, 1, y su marca sin página entra con el id de su opción de filtro', () => {
  const index = buildCatalogIndex([products[1], example]);
  assert.deepEqual(index.brands, [['marca-beta', 'Marca Beta'], ['marca-sintetica-nandu', 'Marca Sintética Ñandú']]);
  assert.equal(index.products[0].length, 8);
  assert.deepEqual(index.products[1].slice(8), [1]);
  const [plain, marked] = parsed(JSON.stringify(index));
  assert.equal(plain.isExample, false);
  assert.equal(marked.isExample, true);
  assert.equal(marked.brandId, 'marca-sintetica-nandu');
  assert.equal(marked.brandName, 'Marca Sintética Ñandú');
});

test('un índice dañado es una falla, nunca una lista más corta', () => {
  const good = () => JSON.parse(JSON.stringify(buildCatalogIndex(products)));
  const damaged = (change, why) => {
    const index = good();
    change(index);
    return failure(index, why);
  };
  failure('', 'texto vacío');
  failure('{"version":2,', 'JSON cortado');
  failure('[]', 'una lista');
  failure('null', 'null');
  // Otra versión, sin versión o con otro tipo.
  assert.match(damaged(index => { index.version = 1; }, 'la versión anterior'), /versión 1/);
  damaged(index => { delete index.version; }, 'sin versión');
  damaged(index => { index.version = '2'; }, 'versión como texto');
  // Una clave que esta versión no conoce.
  assert.match(damaged(index => { index.extra = []; }, 'clave de más'), /extra/);
  // Una tabla que falta o que no tiene la forma.
  damaged(index => { delete index.brands; }, 'sin tabla de marcas');
  damaged(index => { delete index.categories; }, 'sin tabla de categorías');
  damaged(index => { delete index.words; }, 'sin tabla de palabras');
  for (const word of ['', 'dos palabras', 'Nitrilo', 'ácido', 7, null, '!']) damaged(index => { index.words[0] = word; }, `la palabra ${JSON.stringify(word)}`);
  damaged(index => { delete index.products; }, 'sin productos');
  damaged(index => { index.products = {}; }, 'productos que no son una lista');
  damaged(index => { index.brands[0] = ['marca-alfa']; }, 'una fila de marca sin nombre');
  damaged(index => { index.brands[0] = ['Marca Alfa', 'Marca Alfa']; }, 'un id de marca que no tiene forma de id');
  damaged(index => { index.categories[1] = ['soldadura', 7]; }, 'un nombre de categoría que no es texto');
  // Un producto con un campo de otro tipo, de más o de menos.
  damaged(index => { index.products[0] = index.products[0].slice(0, 7); }, 'un producto con siete campos');
  damaged(index => { index.products[0].push(1, 1); }, 'un producto con diez campos');
  damaged(index => { index.products[0][0] = 'Guante Sintético'; }, 'un id que no tiene forma de id');
  damaged(index => { index.products[1][0] = index.products[0][0]; }, 'un id repetido');
  damaged(index => { index.products[0][1] = ''; }, 'sin nombre');
  damaged(index => { index.products[0][2] = 1; }, 'un código que no es texto');
  damaged(index => { index.products[0][3] = 2; }, 'una marca fuera de su tabla');
  damaged(index => { index.products[0][3] = '0'; }, 'una marca que no es una posición');
  damaged(index => { index.products[0][4] = [0, 9]; }, 'una categoría fuera de su tabla');
  damaged(index => { index.products[0][4] = [0, 0]; }, 'una categoría repetida');
  damaged(index => { index.products[0][4] = 0; }, 'categorías que no son una lista');
  damaged(index => { index.products[0][6] = ['SP-1-8']; }, 'variantes que no van en pares');
  damaged(index => { index.products[0][6] = ['SP-1-8', 8]; }, 'una etiqueta que no es texto');
  damaged(index => { index.products[0][7] = [0, 3]; }, 'una palabra fuera de su tabla');
  damaged(index => { index.products[0][7] = [0, 0]; }, 'una palabra repetida');
  damaged(index => { index.products[0][7] = 'nitrilo'; }, 'palabras que no son una lista');
  damaged(index => { index.products[1].push(0); }, 'un noveno campo que no es 1');
  // Una foto que no se entiende.
  damaged(index => { index.products[1][5] = null; }, 'una foto nula');
  damaged(index => { index.products[0][5] = [1000, 800, 'Guante', [file('a-320')]]; }, 'una foto con un archivo de menos');
  damaged(index => { index.products[0][5] = [1000, 0, 'Guante', [file('a-320'), file('a-640')]]; }, 'una foto sin alto');
  damaged(index => { index.products[0][5] = [1000.5, 800, 'Guante', [file('a-320'), file('a-640')]]; }, 'un ancho que no es entero');
  damaged(index => { index.products[0][5] = [1000, 800, '', [file('a-320'), file('a-640')]]; }, 'una foto sin texto alternativo');
  // Una dirección de foto que no es una ruta de este sitio con una sola «/» ni una dirección https.
  for (const address of ['//otro.example/a.webp', '_astro/a.webp', '/\\otro.example/a.webp', 'javascript:alert(1)', 'http://otro.example/a.webp', '/_astro/a b.webp', '/_astro/a.webp,x']) {
    damaged(index => { index.products[0][5][3] = [file('a-320'), address]; }, `el archivo «${address}»`);
  }
  for (const address of ['http://fabricante.example/lente.jpg', '//fabricante.example/lente.jpg', '/lente.jpg', 'https://', 'https://fabricante.example/len te.jpg', 'data:image/png;base64,AAAA']) {
    damaged(index => { index.products[3][5][3] = address; }, `la dirección «${address}»`);
  }
});

test('con el total de la página, un índice con otro número de productos o sin productos es una falla', () => {
  const good = JSON.stringify(buildCatalogIndex(products));
  const failureFor = (text, count, why) => {
    const result = parseCatalogIndex(text, { count });
    assert.equal(result.ok, false, `${why}: se leyó como bueno`);
    assert.ok(!('products' in result), `${why}: una falla no trae una lista más corta`);
    return result.reason;
  };
  // El mismo número que la página: se lee entero.
  const same = parseCatalogIndex(good, { count: products.length });
  assert.equal(same.ok, true, same.ok ? '' : same.reason);
  assert.equal(same.products.length, products.length);
  // Una lista recortada, una de más y una vacía (con las tablas bien formadas).
  const cut = JSON.parse(good);
  cut.products = cut.products.slice(0, 2);
  assert.equal(parseCatalogIndex(JSON.stringify(cut)).ok, true, 'sin el total, una lista recortada bien formada se lee');
  assert.match(failureFor(JSON.stringify(cut), products.length, 'recortada'), /lleva 2 productos y la página tiene 4/);
  assert.match(failureFor(good, 3, 'de más'), /lleva 4 productos y la página tiene 3/);
  const empty = JSON.parse(good);
  empty.products = [];
  assert.match(failureFor(JSON.stringify(empty), products.length, 'vacía'), /no lleva ningún producto/);
  // Vacía es una falla aunque la página diga 0: el catálogo con búsqueda solo existe con productos.
  assert.match(failureFor(JSON.stringify(empty), 0, 'vacía con 0'), /no lleva ningún producto/);
  // Un total que no es un entero no compara nada: la falla es de la página, y se dice.
  assert.match(failureFor(good, Number.NaN, 'total NaN'), /la página no dice cuántos productos/);
  assert.match(failureFor(good, -1, 'total negativo'), /la página no dice cuántos productos/);
});
