// Las palabras de búsqueda de una ficha (src/lib/search-keywords.mjs): solo lo que su texto publicado afirma, y solo lo
// que su nombre no dice. Los productos son sintéticos de prueba; nunca se importan en el sitio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FILLER_WORDS, matchesSearchText, PRODUCT_WORD_MARK, searchText } from '../src/lib/search.mjs';
import { productKeywords, USEFUL_WORDS, WITHOUT_WORDS } from '../src/lib/search-keywords.mjs';

/** Un producto con la forma pública que lee `productKeywords`. */
const product = (name, fields = {}) => ({
  name, brandName: 'Marca Alfa', code: 'SP-100', categoryIds: ['manos'], categoryNames: ['Protección de manos'], variants: [],
  summary: '', characteristics: [], specifications: [], standards: [], ...fields,
});
const words = (summary, fields = {}) => productKeywords(product('Guante sintético', { summary, ...fields }));

test('las palabras salen del resumen, las características, las especificaciones y las normas, en singular y sin repetir', () => {
  assert.deepEqual(productKeywords(product('Guante sintético', {
    summary: 'Guante para soldador, de carnazas curtidas.',
    characteristics: ['Resistente a chispas y al calor', 'Forro de algodón'],
    specifications: [{ name: 'Recubrimiento', value: 'Nitrilo' }, { name: 'Color', value: 'Amarillo' }],
    standards: ['EN 388:2016 4131X', 'NOM-113-STPS-2009'],
  })), ['algodon', 'amarillo', 'calor', 'carnaza', 'chispa', 'en388', 'forro', 'nitrilo', 'nom113stps2009', 'soldador']);
  // Lo que ya dicen el nombre, la marca, la categoría o una variante no se repite.
  assert.deepEqual(productKeywords(product('Guante de nitrilo sintético', { summary: 'De nitrilo, con palma de látex.' })), ['latex']);
  // Una ficha sin texto no tiene palabras: no se deduce nada.
  assert.deepEqual(productKeywords(product('Guante sintético')), []);
  // Solo las palabras de la lista: una frase cualquiera no agrega nada.
  assert.deepEqual(words('El producto ideal para nuestros mejores clientes de todo el país.'), []);
});

test('lo que la ficha niega no cuenta, y de unas pocas palabras se guarda que falta', () => {
  assert.deepEqual(words('Libre de látex.'), ['sinlatex']);
  assert.deepEqual(words('Libre de látex y silicona.'), ['sinlatex', 'sinsilicona']);
  assert.deepEqual(words('No fabricado con látex de caucho natural.'), []);
  assert.deepEqual(words('Tres veces más resistente a la perforación que el látex.'), ['perforacion']);
  assert.deepEqual(words('Sin polvo, de nitrilo.'), ['nitrilo', 'sinpolvo']);
  // Una coma o un punto cierran la negación.
  assert.deepEqual(words('Sin costuras, forro de algodón. Palma de cuero.'), ['algodon', 'cuero', 'forro', 'sincostura']);
  for (const word of WITHOUT_WORDS) assert.ok(!FILLER_WORDS.has(word));
});

test('un color cuenta solo en una frase que habla del color, y «corte» solo si la prenda lo resiste', () => {
  assert.deepEqual(words('Disponible en azul.'), ['azul']);
  assert.deepEqual(words('Para la línea azul del metro.'), []);
  assert.deepEqual(words('Alta resistencia al corte.'), ['anticorte']);
  assert.deepEqual(words('Nivel de corte A5 ANSI.'), ['a5', 'anticorte']);
  assert.deepEqual(words('De corte recto y talle amplio.'), []);
});

test('un accesorio no lleva las palabras del producto al que se pone', () => {
  const clip = product('Clip para guantes', { summary: 'Sujeta guantes de carnaza al cinturón.' });
  assert.deepEqual(productKeywords(clip), []);
  assert.deepEqual(productKeywords(product('Soporte para careta', { categoryIds: ['ojos-y-cara'], summary: 'De aluminio, para caretas de policarbonato.' })), []);
});

test('cuando el nombre no dice qué es, lo dice su ficha, con su marca', () => {
  const lente = product('TORRENT SINTÉTICO SP1', {
    categoryIds: ['ojos-y-cara'], categoryNames: ['Protección de ojos y cara'], summary: 'Lentes de policarbonato con mica clara.',
  });
  assert.equal(productKeywords(lente)[0], `lente${PRODUCT_WORD_MARK}`);
  const text = searchText({ ...lente, keywords: productKeywords(lente) });
  for (const query of ['lente', 'lentes', 'gafas', 'lentes claros', 'lentes de policarbonato']) assert.equal(matchesSearchText(text, query), true, query);
  assert.equal(matchesSearchText(text, 'guantes'), false);
});

test('las listas están normalizadas: minúsculas, sin acentos ni espacios', () => {
  for (const word of [...USEFUL_WORDS, ...WITHOUT_WORDS]) assert.match(word, /^[a-z]+$/, word);
});
