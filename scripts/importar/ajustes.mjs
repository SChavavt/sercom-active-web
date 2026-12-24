// La configuración de una marca (scripts/importar/marcas/<brandId>.mjs): el único lugar donde entra el juicio de una
// persona. Es una tabla revisada, nunca texto de un producto (salvo las etiquetas que el sitio pone a un documento o a
// una variante cuando la del fabricante no sirve, y el sustantivo de una categoría: la prueba de origen los nombra uno
// por uno). Se revisa estrictamente: una clave que no se conoce es un error que la nombra, para que una clave mal
// escrita no diga en silencio «sin esa regla».
//
// El módulo de una marca exporta:
//   settings  la configuración (obligatoria), con las claves de `SETTINGS_KEYS`;
//   reader    (opcional) una función pura fila → fila para lo que una tabla no puede decir; solo elige, parte en los
//             separadores del fabricante y une líneas seguidas de la página: la prueba de origen lo hace cumplir;
//   pageKey   (opcional) una función pura dirección → texto: dos direcciones con el mismo texto son la misma página
//             (así se reconoce una ficha escrita a mano cuya fuente es la misma página con otra ruta).
// Nada más. El detalle de cada clave, con un ejemplo, está en docs/importar-un-catalogo.md.
import { validDate, validateCatalog } from '../../src/lib/catalog-policy.mjs';
import { AUDIT_CHECKS } from './auditoria.mjs';
import { formatCount } from '../../src/lib/pagination.mjs';

/** Lo que puede exportar el módulo de una marca. */
export const MODULE_EXPORTS = Object.freeze(['settings', 'reader', 'pageKey']);

/** Las claves de la configuración, cada una con lo que dice. */
export const SETTINGS_KEYS = Object.freeze({
  approvedOn: 'la fecha (AAAA-MM-DD) en que se aprobó la primera importación de la marca: la de approval.on de cada ficha',
  modelLabels: 'las etiquetas de codes que dan el código del producto, en orden de preferencia',
  titleIsModel: 'el título de la página es el código del producto',
  modelWords: 'las palabras con que la marca presenta el código de un producto en sus textos («modelo»): una descripción o una característica que presenta así un código que no es del producto (ni el de una de sus variantes, ni el principio del suyo antes de un guion) nombra otro modelo',
  noModel: 'el fabricante no publica un código para un producto: las fichas no llevan model',
  modelByUrl: 'el código de una página, por su dirección (dos páginas de una tienda comparten un código)',
  titleCodeLabel: 'la etiqueta de codes que se compara con el título: el informe avisa cuando es distinta',
  titleSeparator: 'el texto con que el fabricante separa las piezas del título («código - nombre - rasgo»): para la prueba de origen, cada pieza es una pieza de la página, y también lo que sigue al código al principio del título',
  only: 'una clave de la fila que debe tener un valor para que la fila se lea (las demás son de otra marca del mismo sitio)',
  skip: 'páginas que no son productos, por código o por dirección, cada una con su motivo',
  hold: 'productos que no se importan hasta que alguien decida (sus datos bajados están mal, o su página dice que no está listo), por código o por dirección, cada uno con su motivo: el informe los lista entre los retenidos, su ficha de antes no se conserva y la revisión de lo bajado no los cuenta, aunque sus códigos siguen contando para revisar a los demás',
  categories: 'la tabla de categorías: nombre del fabricante → categorías del sitio, null (no decide) u «out» (fuera de las diez)',
  defaultCategoryIds: 'las categorías de todos los productos de la marca, cuando sus páginas no tienen ninguna',
  productCategoryIds: 'las categorías de un producto, por código o por dirección, cuando su página no tiene ninguna',
  productCategories: 'las categorías de un producto, por código o por dirección, aunque su página tenga categorías: ganan sobre la tabla',
  nameFrom: '«title»: el nombre es el título; «noun»: el sustantivo de su categoría seguido del código',
  names: 'el nombre de un producto, por código o por dirección: un texto que está en su página',
  nouns: 'el sustantivo con que empieza el nombre de un producto, por código o por dirección, seguido de su código: un texto que está en su página o en sus páginas hermanas (las de su última categoría del fabricante)',
  nounsBeforeName: 'el sustantivo que va antes del nombre publicado de un producto que no dice qué es, por código o por dirección: un texto que está en su página o en sus páginas hermanas',
  descriptionFrom: '«summary» o «description»: de dónde salen las frases de la descripción (sin la clave, del resumen y si no hay, del primer párrafo de la descripción)',
  features: 'false: las líneas de features no se usan como características',
  bulletItems: 'true: en una lista de características con viñetas, una línea sin viñeta sigue el elemento de la anterior',
  lowercaseJoins: 'false: una línea que empieza con minúscula no sigue por eso la anterior (una lista del fabricante con elementos en minúscula); sin la clave, sí la sigue',
  descriptionLines: 'true: los elementos de description son las líneas de un solo texto, partido en secciones por sus encabezados (una línea que termina en «:» y no niega)',
  englishPages: 'true: en una página en inglés (su resumen o el primer párrafo de su descripción lo están) se deja fuera todo su texto, también las líneas cortas; quedan el nombre y las normas',
  normSpecs: 'las filas de la tabla cuyo valor es una lista de normas',
  dropSpecs: 'las filas de la tabla que nunca se muestran',
  variantSpecs: 'las filas de la tabla que no se muestran cuando el producto tiene variantes con ese atributo: su nombre, o { name, attribute } cuando el atributo de las variantes se llama de otra forma',
  specNames: 'los únicos nombres de fila que se admiten',
  dropSpecValuesStartingWith: 'el principio de un valor que no es un valor (el texto de un control del formulario)',
  variantLabels: 'etiqueta del fabricante → etiqueta que se muestra, para las etiquetas que la revisión señala',
  codeAsLabel: 'cuando la etiqueta de una variante no se puede usar, su código es su etiqueta',
  oneSelector: 'true: las opciones bajadas son las de cada selector, no sus combinaciones; un producto con opciones de dos selectores o más no lleva variantes',
  variantsNotOffered: 'las variantes que no se ofrecen, por el valor de un atributo ({ attribute, value })',
  dropValues: 'valores publicados que no son del producto (una talla que una hoja de cálculo volvió fecha): { value, products? }; la fila o la variante que lleva ese valor exacto se deja fuera',
  brokenTexts: 'textos que la página del fabricante publica rotos (una palabra cortada y pegada, una cifra que no puede ser), por la huella sha256 del texto limpio (una línea, o una frase entera de la descripción, que se detiene antes de ella) y los productos que lo llevan: { sha256, products, reason }; ese texto se deja fuera y se cuenta como texto roto, sin copiarlo en la configuración',
  englishTexts: 'textos que la página del fabricante publica en inglés (o una lista con un elemento en inglés), por la huella sha256 del texto como se publicaría, con los productos que lo llevan o sin ellos (todos los de la marca): { sha256, products?, reason }; ese texto se deja fuera entero, sin copiarlo en la configuración',
  documentLabels: 'la etiqueta de la ficha técnica: { one, several }, y several lleva «{nombre}»',
  documentLabelsAsPublished: 'las etiquetas de los documentos se admiten como las publica el fabricante',
  saleUnits: 'categoría del sitio → unidad de venta, para los productos cuyas categorías están todas en la tabla',
  placeholderPhotos: 'fotos de relleno que no se usan: su sha256 (el de los bytes del archivo bajado o el campo sha256 de la foto en productos.jsonl) o su dirección',
  mainPhotos: 'la foto principal de un producto cuando la de su página no sirve (no se bajó, es chica, es la de otro producto o su servidor no se pudo leer), por código o por dirección: { model o url, file, photoUrl, reason }, otra foto del mismo producto que publica su fabricante, bajada a la carpeta de la descarga (file, relativo a ella) desde photoUrl',
  withoutPhoto: 'productos que se escriben sin foto (un fabricante pidió quitarla), por código o por dirección, cada uno con su motivo: la ficha se escribe sin image y su foto se quita de la carpeta de fotos',
  retired: 'productos que el negocio dejó de ofrecer, por código ({ model, reason }) o por id ({ id, reason })',
  acknowledged: 'hallazgos de la revisión que alguien revisó y están bien: { check, products | max, reason }, con un motivo de 20 caracteres o más y los productos que cubre o cuántas filas como máximo',
});

/** Lo que puede valer una entrada de la tabla de categorías además de un objeto. */
export const CATEGORY_OUT = 'out';
const CATEGORY_ENTRY_KEYS = new Set(['categoryIds', 'noun', 'alone']);
/** La marca del nombre del documento en la etiqueta de varios documentos. */
export const DOCUMENT_NAME_MARK = '{nombre}';

const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim() !== '' && value === value.trim();
/** Lo menos que mide el motivo de un reconocimiento. */
export const MIN_REASON_LENGTH = 20;
/** Un motivo: de `MIN_REASON_LENGTH` caracteres o más sin contar los espacios de los extremos, y con letras o cifras. */
const isReason = value => [...value.trim()].length >= MIN_REASON_LENGTH && /[\p{L}\p{N}]/u.test(value);
const isTextList = value => Array.isArray(value) && value.every(isText);
const isHttps = value => typeof value === 'string' && value.startsWith('https://');

/**
 * Revisa el módulo de una marca: lo que exporta y su configuración.
 * @param {Record<string, unknown>} module lo que exporta el módulo
 * @param {{ categoryIds: string[], brandId?: string, registry?: unknown, categories?: unknown[] }} context las categorías
 *   del catálogo (y, para revisar las unidades de venta con el validador, el registro y las categorías completas)
 * @returns {string[]} los errores, cada uno con la clave; ninguno si está bien
 */
export function validateModule(module, context) {
  const errors = [];
  for (const name of Object.keys(module)) {
    if (!MODULE_EXPORTS.includes(name)) errors.push(`el módulo exporta «${name}», que el importador no lee; exporta solo settings y, si hacen falta, reader y pageKey.`);
  }
  if (module.reader !== undefined && typeof module.reader !== 'function') errors.push('reader debe ser una función fila → fila.');
  if (module.pageKey !== undefined && typeof module.pageKey !== 'function') errors.push('pageKey debe ser una función dirección → texto.');
  if (!isRecord(module.settings)) return [...errors, 'falta settings: el módulo exporta la configuración de la marca como un objeto.'];
  return [...errors, ...validateSettings(module.settings, context)];
}

/**
 * Revisa la configuración de una marca, clave por clave.
 * @param {Record<string, any>} settings
 * @param {{ categoryIds: string[], brandId?: string, registry?: unknown, categories?: unknown[] }} context
 * @returns {string[]}
 */
export function validateSettings(settings, { categoryIds, brandId, registry, categories }) {
  const errors = [];
  const say = (key, text) => errors.push(`settings.${key}: ${text}`);
  const known = new Set(categoryIds);
  const checkIds = (key, ids) => {
    if (!isTextList(ids) || !ids.length) return say(key, 'debe ser una lista de ids de categorías del sitio, con al menos uno.');
    for (const id of ids) if (!known.has(id)) say(key, `«${id}» no es una categoría del catálogo; usa una de ${[...known].join(', ')}.`);
  };
  const checkMap = (key, check) => {
    if (!isRecord(settings[key])) return say(key, 'debe ser un objeto.');
    for (const [entry, value] of Object.entries(settings[key])) check(`${key}[${JSON.stringify(entry)}]`, entry, value);
  };

  for (const key of Object.keys(settings)) if (!(key in SETTINGS_KEYS)) say(key, 'clave desconocida; las claves de la configuración están en docs/importar-un-catalogo.md.');

  if (!validDate(settings.approvedOn)) say('approvedOn', 'falta o no es una fecha AAAA-MM-DD; escribe el día en que se aprobó la primera importación de la marca.');
  for (const key of ['titleIsModel', 'noModel', 'features', 'englishPages', 'bulletItems', 'lowercaseJoins', 'descriptionLines', 'codeAsLabel', 'oneSelector', 'documentLabelsAsPublished']) {
    if (key in settings && typeof settings[key] !== 'boolean') say(key, 'debe ser true o false.');
  }
  if ('titleSeparator' in settings && (typeof settings.titleSeparator !== 'string' || settings.titleSeparator.trim() === '')) {
    say('titleSeparator', 'debe ser un texto que no sea solo espacios: el separador de las piezas del título, como lo escribe el fabricante.');
  }
  for (const key of ['modelLabels', 'modelWords', 'normSpecs', 'dropSpecs', 'specNames', 'dropSpecValuesStartingWith']) {
    if (key in settings && !isTextList(settings[key])) say(key, 'debe ser una lista de textos.');
  }
  // Una fila que dicen las variantes: su nombre, que es el del atributo de las variantes, o { name, attribute } cuando la
  // tabla la nombra de otra forma («Tallas» y el atributo «Talla»).
  if ('variantSpecs' in settings) {
    if (!Array.isArray(settings.variantSpecs)) say('variantSpecs', 'debe ser una lista de nombres de fila o de { name, attribute }.');
    else settings.variantSpecs.forEach((entry, i) => {
      if (isText(entry)) return;
      if (!isRecord(entry) || Object.keys(entry).some(name => !['name', 'attribute'].includes(name)) || !isText(entry.name) || !isText(entry.attribute)) {
        say(`variantSpecs[${i}]`, 'debe ser el nombre de una fila o { name, attribute }: el nombre de la fila y el del atributo de las variantes, dos textos.');
      }
    });
  }
  if (settings.noModel === true && (settings.modelLabels?.length || settings.titleIsModel || settings.modelByUrl || settings.titleCodeLabel)) {
    say('noModel', 'una marca sin códigos no lleva modelLabels, titleIsModel, modelByUrl ni titleCodeLabel.');
  }
  if (settings.noModel !== true && !settings.titleIsModel && !settings.modelLabels?.length) {
    say('modelLabels', 'falta: di qué etiqueta de codes es el código del producto, o titleIsModel: true, o noModel: true.');
  }
  if ('modelByUrl' in settings) checkMap('modelByUrl', (key, url, code) => {
    if (!isHttps(url)) say(key, 'la clave debe ser la dirección https de la página.');
    if (!isText(code)) say(key, 'debe ser el código, un texto.');
  });
  for (const key of ['titleCodeLabel', 'only']) if (key in settings && !isText(settings[key])) say(key, 'debe ser un texto.');
  // Una lista de productos por código o por dirección, cada uno con su motivo (`skip`, `hold` y `withoutPhoto`).
  const checkProductList = (name, why) => {
    if (!(name in settings)) return;
    if (!Array.isArray(settings[name])) return say(name, 'debe ser una lista de { model o url, reason }.');
    settings[name].forEach((entry, i) => {
      const key = `${name}[${i}]`;
      if (!isRecord(entry)) return say(key, 'debe ser un objeto { model o url, reason }.');
      for (const field of Object.keys(entry)) if (!['model', 'url', 'reason'].includes(field)) say(`${key}.${field}`, 'clave desconocida; usa model o url, y reason.');
      if (('model' in entry) === ('url' in entry)) say(key, 'lleva model o url, uno de los dos.');
      if ('model' in entry && !isText(entry.model)) say(`${key}.model`, 'debe ser un texto.');
      if ('url' in entry && !isHttps(entry.url)) say(`${key}.url`, 'debe ser la dirección https de la página.');
      if (!isText(entry.reason)) say(`${key}.reason`, `falta el motivo; escribe ${why}.`);
    });
  };
  checkProductList('skip', 'por qué esa página no es un producto');
  checkProductList('hold', 'por qué ese producto no se importa todavía');
  checkProductList('withoutPhoto', 'por qué ese producto va sin foto');
  // `mainPhotos`: como las listas de arriba, y cada entrada con el archivo bajado (`file`, relativo a la carpeta de la
  // descarga, sin salir de ella) y la dirección https de donde se bajó (`photoUrl`).
  if ('mainPhotos' in settings) {
    if (!Array.isArray(settings.mainPhotos)) say('mainPhotos', 'debe ser una lista de { model o url, file, photoUrl, reason }.');
    else settings.mainPhotos.forEach((entry, i) => {
      const key = `mainPhotos[${i}]`;
      if (!isRecord(entry)) return say(key, 'debe ser un objeto { model o url, file, photoUrl, reason }.');
      for (const field of Object.keys(entry)) if (!['model', 'url', 'file', 'photoUrl', 'reason'].includes(field)) say(`${key}.${field}`, 'clave desconocida; usa model o url, file, photoUrl y reason.');
      if (('model' in entry) === ('url' in entry)) say(key, 'lleva model o url, uno de los dos.');
      if ('model' in entry && !isText(entry.model)) say(`${key}.model`, 'debe ser un texto.');
      if ('url' in entry && !isHttps(entry.url)) say(`${key}.url`, 'debe ser la dirección https de la página.');
      if (!isText(entry.file) || entry.file.startsWith('/') || entry.file.split(/[\\/]/).includes('..')) say(`${key}.file`, 'debe ser el archivo de la foto, relativo a la carpeta de la descarga y dentro de ella.');
      if (!isHttps(entry.photoUrl)) say(`${key}.photoUrl`, 'debe ser la dirección https de donde se bajó la foto.');
      if (!isText(entry.reason)) say(`${key}.reason`, 'falta el motivo; escribe por qué la foto de la página no sirve.');
    });
  }

  let nouns = 0;
  if ('categories' in settings) checkMap('categories', (key, _name, entry) => {
    if (entry === null || entry === CATEGORY_OUT) return;
    if (!isRecord(entry)) return say(key, `debe ser { categoryIds, noun?, alone? }, null (no decide) o «${CATEGORY_OUT}» (fuera de las diez categorías).`);
    for (const field of Object.keys(entry)) if (!CATEGORY_ENTRY_KEYS.has(field)) say(`${key}.${field}`, 'clave desconocida; una entrada lleva categoryIds y, si hace falta, noun y alone.');
    checkIds(`${key}.categoryIds`, entry.categoryIds);
    if ('noun' in entry) {
      if (!isText(entry.noun)) say(`${key}.noun`, 'debe ser un texto.');
      else nouns += 1;
    }
    if ('alone' in entry && entry.alone !== true) say(`${key}.alone`, 'solo puede ser true.');
  });
  if ('defaultCategoryIds' in settings) checkIds('defaultCategoryIds', settings.defaultCategoryIds);
  if ('productCategoryIds' in settings) checkMap('productCategoryIds', (key, _, ids) => checkIds(key, ids));
  if ('productCategories' in settings) checkMap('productCategories', (key, product, ids) => {
    checkIds(key, ids);
    if (isRecord(settings.productCategoryIds) && Object.hasOwn(settings.productCategoryIds, product)) say(key, 'el producto también está en productCategoryIds; deja solo productCategories, que gana siempre.');
  });
  if (!('categories' in settings) && !('defaultCategoryIds' in settings)) say('categories', 'falta: una marca lleva su tabla de categorías o defaultCategoryIds.');
  if ('nameFrom' in settings && !['title', 'noun'].includes(settings.nameFrom)) say('nameFrom', 'debe ser «title» o «noun».');
  if (settings.nameFrom === 'noun' && settings.noModel === true) say('nameFrom', 'el nombre con el sustantivo de la categoría lleva el código, y la marca no tiene códigos.');
  if (settings.nameFrom === 'noun' && !nouns) say('nameFrom', '«noun» necesita el sustantivo (noun) de al menos una categoría de la tabla.');
  if ('names' in settings) checkMap('names', (key, _, name) => { if (!isText(name)) say(key, 'debe ser el nombre, un texto.'); });
  if ('nouns' in settings) {
    if (settings.noModel === true) say('nouns', 'el nombre con un sustantivo lleva el código, y la marca no tiene códigos.');
    checkMap('nouns', (key, product, noun) => {
      if (!isText(noun)) say(key, 'debe ser el sustantivo, un texto.');
      if (isRecord(settings.names) && Object.hasOwn(settings.names, product)) say(key, 'el producto también está en names; un producto lleva su nombre (names) o su sustantivo (nouns), no los dos.');
    });
  }
  if ('nounsBeforeName' in settings) checkMap('nounsBeforeName', (key, product, noun) => {
    if (!isText(noun)) say(key, 'debe ser el sustantivo, un texto.');
    for (const other of ['names', 'nouns']) {
      if (isRecord(settings[other]) && Object.hasOwn(settings[other], product)) say(key, `el producto también está en ${other}; un producto lleva un sustantivo antes de su nombre publicado (nounsBeforeName) o ${other}, no los dos.`);
    }
  });
  if ('descriptionFrom' in settings && !['summary', 'description'].includes(settings.descriptionFrom)) say('descriptionFrom', 'debe ser «summary» o «description».');
  if ('variantLabels' in settings) checkMap('variantLabels', (key, _, label) => { if (!isText(label)) say(key, 'debe ser la etiqueta que se muestra, un texto.'); });
  if ('variantsNotOffered' in settings) {
    if (!Array.isArray(settings.variantsNotOffered)) say('variantsNotOffered', 'debe ser una lista de { attribute, value }.');
    else settings.variantsNotOffered.forEach((entry, i) => {
      const key = `variantsNotOffered[${i}]`;
      if (!isRecord(entry) || Object.keys(entry).some(name => !['attribute', 'value'].includes(name)) || !isText(entry.attribute) || !isText(entry.value)) say(key, 'debe ser { attribute, value }, dos textos.');
    });
  }
  if ('dropValues' in settings) {
    if (!Array.isArray(settings.dropValues)) say('dropValues', 'debe ser una lista de { value, products? }.');
    else settings.dropValues.forEach((entry, i) => {
      const key = `dropValues[${i}]`;
      if (!isRecord(entry)) return say(key, 'debe ser un objeto { value, products? }.');
      for (const name of Object.keys(entry)) if (!['value', 'products'].includes(name)) say(`${key}.${name}`, 'clave desconocida; usa value y, si hace falta, products.');
      if (!isText(entry.value)) say(`${key}.value`, 'debe ser el valor exacto que se deja fuera, un texto.');
      if ('products' in entry && (!isTextList(entry.products) || !entry.products.length)) say(`${key}.products`, 'debe ser una lista de códigos o direcciones de los productos.');
    });
  }
  if ('brokenTexts' in settings) {
    if (!Array.isArray(settings.brokenTexts)) say('brokenTexts', 'debe ser una lista de { sha256, products, reason }.');
    else settings.brokenTexts.forEach((entry, i) => {
      const key = `brokenTexts[${i}]`;
      if (!isRecord(entry)) return say(key, 'debe ser un objeto { sha256, products, reason }.');
      for (const name of Object.keys(entry)) if (!['sha256', 'products', 'reason'].includes(name)) say(`${key}.${name}`, 'clave desconocida; usa sha256, products y reason.');
      if (!(typeof entry.sha256 === 'string' && /^[0-9a-f]{64}$/.test(entry.sha256))) say(`${key}.sha256`, 'debe ser la huella sha256 del texto limpio, 64 cifras hexadecimales en minúsculas.');
      if (!isTextList(entry.products) || !entry.products?.length) say(`${key}.products`, 'debe ser una lista de códigos o direcciones de los productos que llevan ese texto.');
      if (!isText(entry.reason)) say(`${key}.reason`, 'falta el motivo; escribe qué está roto en ese texto, sin copiarlo.');
      else if (!isReason(entry.reason)) say(`${key}.reason`, `el motivo debe decir qué está roto: ${formatCount(MIN_REASON_LENGTH)} caracteres o más, no solo signos.`);
    });
  }
  if ('englishTexts' in settings) {
    if (!Array.isArray(settings.englishTexts)) say('englishTexts', 'debe ser una lista de { sha256, products?, reason }.');
    else settings.englishTexts.forEach((entry, i) => {
      const key = `englishTexts[${i}]`;
      if (!isRecord(entry)) return say(key, 'debe ser un objeto { sha256, products?, reason }.');
      for (const name of Object.keys(entry)) if (!['sha256', 'products', 'reason'].includes(name)) say(`${key}.${name}`, 'clave desconocida; usa sha256, products y reason.');
      if (!(typeof entry.sha256 === 'string' && /^[0-9a-f]{64}$/.test(entry.sha256))) say(`${key}.sha256`, 'debe ser la huella sha256 del texto como se publicaría, 64 cifras hexadecimales en minúsculas.');
      if ('products' in entry && (!isTextList(entry.products) || !entry.products.length)) say(`${key}.products`, 'debe ser una lista de códigos o direcciones de los productos que llevan ese texto.');
      if (!isText(entry.reason)) say(`${key}.reason`, 'falta el motivo; escribe qué texto es y por qué se deja fuera, sin copiarlo.');
      else if (!isReason(entry.reason)) say(`${key}.reason`, `el motivo debe decir qué texto es: ${formatCount(MIN_REASON_LENGTH)} caracteres o más, no solo signos.`);
    });
  }
  if ('documentLabels' in settings) {
    const labels = settings.documentLabels;
    if (!isRecord(labels) || Object.keys(labels).some(name => !['one', 'several'].includes(name)) || !isText(labels.one) || !isText(labels.several)) {
      say('documentLabels', 'debe ser { one, several }, dos textos.');
    } else if (!labels.several.includes(DOCUMENT_NAME_MARK)) say('documentLabels.several', `debe llevar ${DOCUMENT_NAME_MARK}, donde va el nombre de cada documento.`);
    if (settings.documentLabelsAsPublished === true) say('documentLabels', 'no va con documentLabelsAsPublished: los documentos llevan una etiqueta o la otra.');
  }
  if ('saleUnits' in settings) checkMap('saleUnits', (key, id, unit) => {
    if (!known.has(id)) say(key, `«${id}» no es una categoría del catálogo.`);
    if (!isText(unit)) return say(key, 'debe ser la unidad de venta, un texto.');
    // La forma de la unidad, con la regla del validador: una ficha de prueba con esa unidad.
    if (registry && categories && brandId) {
      const probe = { id: `${brandId}-prueba-de-unidad`, brandId, name: 'Prueba de unidad', categoryIds: [id], status: 'draft', saleUnit: unit };
      const found = validateCatalog({ schemaVersion: 1, categories, products: [probe], origins: { [probe.id]: { file: `${brandId}.json`, index: 0 } } }, registry)
        .filter(error => error.includes('.saleUnit'));
      for (const error of found) say(key, error.slice(error.indexOf('.saleUnit: ') + '.saleUnit: '.length));
    }
  });
  if ('placeholderPhotos' in settings) {
    if (!Array.isArray(settings.placeholderPhotos) || !settings.placeholderPhotos.every(value => /^[0-9a-f]{64}$/.test(value) || isHttps(value))) {
      say('placeholderPhotos', 'debe ser una lista de sha256 (64 cifras hexadecimales en minúsculas) o de direcciones https.');
    }
  }
  if ('retired' in settings) {
    if (!Array.isArray(settings.retired)) say('retired', 'debe ser una lista de { model o id, reason }.');
    else settings.retired.forEach((entry, i) => {
      const key = `retired[${i}]`;
      if (!isRecord(entry)) return say(key, 'debe ser un objeto { model o id, reason }.');
      for (const name of Object.keys(entry)) if (!['model', 'id', 'reason'].includes(name)) say(`${key}.${name}`, 'clave desconocida; usa model o id, y reason.');
      if (('model' in entry) === ('id' in entry)) say(key, 'lleva model o id, uno de los dos.');
      if ('model' in entry && !isText(entry.model)) say(`${key}.model`, 'debe ser un texto.');
      if ('id' in entry && !(typeof entry.id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id))) say(`${key}.id`, 'debe ser el id de la ficha.');
      if (!isText(entry.reason)) say(`${key}.reason`, 'falta el motivo.');
    });
  }
  if ('acknowledged' in settings) {
    if (!Array.isArray(settings.acknowledged)) say('acknowledged', 'debe ser una lista de { check, products | max, reason }.');
    else settings.acknowledged.forEach((entry, i) => {
      const key = `acknowledged[${i}]`;
      if (!isRecord(entry)) return say(key, 'debe ser un objeto { check, products | max, reason }.');
      for (const name of Object.keys(entry)) if (!['check', 'products', 'max', 'reason'].includes(name)) say(`${key}.${name}`, 'clave desconocida; usa check, products o max, y reason.');
      if (!(entry.check in AUDIT_CHECKS)) say(`${key}.check`, `«${entry.check}» no es una revisión; usa una de ${Object.keys(AUDIT_CHECKS).join(', ')}.`);
      if ('products' in entry && (!isTextList(entry.products) || !entry.products.length)) say(`${key}.products`, 'debe ser una lista de direcciones o códigos de los productos del hallazgo.');
      if ('max' in entry && !(Number.isInteger(entry.max) && entry.max > 0)) say(`${key}.max`, 'debe ser un número entero mayor que 0: cuántas filas del hallazgo cubre como máximo.');
      if (!('products' in entry) && !('max' in entry)) say(key, 'lleva products (los productos que cubre) o max (cuántas filas como máximo); sin ellos cubriría el hallazgo de cualquier tamaño.');
      if ('products' in entry && 'max' in entry) say(key, 'lleva products o max, uno de los dos.');
      if (!isText(entry.reason)) say(`${key}.reason`, 'falta el motivo; escribe qué se revisó y por qué está bien.');
      else if (!isReason(entry.reason)) say(`${key}.reason`, `el motivo debe decir qué se revisó y por qué está bien: ${formatCount(MIN_REASON_LENGTH)} caracteres o más, no solo signos.`);
    });
  }
  return errors;
}
