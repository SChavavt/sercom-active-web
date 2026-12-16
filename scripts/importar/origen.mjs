// La prueba de origen: cada texto de una ficha importada que se supone del fabricante está en la página bajada de ese
// producto. Es lo que hace comprobable la primera ley del importador (nada se inventa y nada se reescribe) sin que nadie
// lea las fichas una por una. Es pura.
//
// Cómo prueba: el texto de la página sale solo de las claves de la fila que guardan el texto del fabricante (`PAGE_KEYS`:
// el título, los códigos, las migas, las categorías, el resumen, la descripción, las características, la tabla, las
// etiquetas y los códigos de las variantes, las normas, el empaque y las etiquetas de los documentos), de la fila bajada
// (no de la que devuelve el lector de la marca), cada texto limpio como lo limpia el importador (`readText`, texto.mjs).
// Nunca de lo que escribió el programa de descarga (`notes`, `raw`, `url`, `fetchedAt`, `brandId`, `lang`, `status`) ni
// de las fotos. Un texto de la ficha tiene que estar dentro de UNA pieza de UNA clave (una fila de la tabla, una norma,
// el resumen, un párrafo de la descripción, una línea de las características…), tal cual y con palabras enteras a sus
// lados. La única unión: párrafos o líneas seguidos de la descripción o de las características que la página parte
// donde no termina la frase (el que se cruza no termina una frase) y que un lector puede unir con un espacio; un texto
// unido así empieza donde empieza uno y termina donde termina otro o donde termina una frase. Dos párrafos que terminan
// su frase no se unen, ni el final de uno con el principio del siguiente. Ningún
// texto se encuentra pegando dos claves, ni dos piezas de otra clave. Una especificación se prueba como par (su nombre
// y su valor, de una misma fila de la tabla) y una variante también (su etiqueta y su código, de una misma opción).
//
// Las piezas que no son del fabricante se excusan una por una y nada más (la misma lista que «Lo único que se excusa»
// en docs/importar-un-catalogo.md): el código que la configuración da a la página (`modelByUrl`), el código agregado al
// nombre, el sustantivo de una categoría de la configuración o el del producto en `nouns` (que tiene que estar en su
// página, sin distinguir mayúsculas), una etiqueta del diccionario de variantes, un código usado como etiqueta
// (también entre paréntesis detrás de una etiqueta repetida), las etiquetas de documentos de la configuración (con el
// nombre publicado del documento o, si no lo tiene, el nombre del archivo de su propia dirección) y las publicadas si
// la configuración las admite, la etiqueta que escribe el programa para la página del producto y el texto alternativo
// de la foto, que es el nombre o su principio. La dirección de cada documento también se prueba: es una de las que la fila
// lista (sus documentos o su página), la misma página para `samePage` (src/lib/address-match.mjs). Un texto que no se
// encuentra es un defecto del importador o del lector, y la importación se detiene (transformar.mjs).
import { DOCUMENT_NAME_MARK } from './ajustes.mjs';
import { samePage } from '../../src/lib/address-match.mjs';
import { fixAddress, listOf, pageAddress, textOf } from './entrada.mjs';
import { byCodeOrPage } from './identidad.mjs';
import { readText } from './texto.mjs';

/** La etiqueta del último documento de cada ficha: la página del producto en el sitio del fabricante. */
export const PRODUCT_PAGE_LABEL = 'Página del producto en el sitio del fabricante';

/** Las claves de la fila que guardan el texto de la página del fabricante; las demás nunca se leen. */
export const PAGE_KEYS = Object.freeze(['title', 'codes', 'breadcrumbs', 'categories', 'summary', 'description', 'features', 'specs', 'variants', 'norms', 'packaging', 'documents']);
/** Las claves cuyos párrafos o líneas seguidos pueden ir unidos con un espacio (`joinedSpans`). */
const JOINED_KEYS = new Set(['description', 'features']);
/** De los objetos de estas claves, solo se leen estos campos (cada uno, una pieza aparte). */
const PIECE_FIELDS = Object.freeze({ codes: ['label', 'value'], specs: ['name', 'value'], variants: ['label', 'code'], documents: ['label'] });

/** Un texto de la fila, limpio; '' si no es un texto. */
const clean = value => (typeof value === 'string' ? readText(value).text : '');

/**
 * Las piezas de texto de una página bajada, cada una limpia: una por texto de cada clave de `PAGE_KEYS` (cada párrafo
 * de la descripción y cada línea de las características, una pieza aparte).
 * @param {Record<string, unknown>} row la fila tal como se bajó
 * @returns {string[]}
 */
export function pagePieces(row) {
  const pieces = [];
  for (const key of PAGE_KEYS) {
    const value = row?.[key];
    const items = Array.isArray(value) ? value : [value];
    const fields = PIECE_FIELDS[key];
    const texts = fields
      ? items.flatMap(item => (item && typeof item === 'object' && !Array.isArray(item) ? fields.map(field => clean(item[field])) : []))
      : items.map(clean);
    pieces.push(...texts.filter(Boolean));
  }
  return pieces;
}

/**
 * El texto de una página bajada: sus piezas (`pagePieces`), una por línea. Un texto de la ficha es de una sola línea,
 * así que nunca se encuentra pegando dos piezas.
 * @param {Record<string, unknown>} row la fila tal como se bajó
 */
export function pageText(row) {
  return pagePieces(row).join('\n');
}

const WORD = /[\p{L}\p{N}]/u;
/** El carácter de `text` que termina antes de `index` (un carácter fuera del plano básico cuenta entero). */
const charBefore = (text, index) => [...text.slice(Math.max(0, index - 2), index)].at(-1) ?? '';
const charAt = (text, index) => [...text.slice(index, index + 2)][0] ?? '';

/**
 * ¿Está `text` en `page`, tal cual y con palabras enteras? Si el texto empieza (o termina) con una letra o una cifra,
 * lo de antes (o lo de después) en la página no puede ser una letra ni una cifra: «Guante» no está en «Guantes».
 */
export function foundIn(page, text) {
  if (!text) return false;
  const first = charAt(text, 0);
  const last = [...text].at(-1) ?? '';
  for (let at = page.indexOf(text); at !== -1; at = page.indexOf(text, at + 1)) {
    const before = charBefore(page, at);
    const after = charAt(page, at + text.length);
    if ((!WORD.test(first) || !WORD.test(before)) && (!WORD.test(last) || !WORD.test(after))) return true;
  }
  return false;
}

/** El nombre del archivo de una dirección, sin «.pdf»: el nombre de un documento que la página publica sin etiqueta. */
const fileName = url => (url.replace(/[?#].*$/, '').split('/').filter(Boolean).pop() ?? '').replace(/\.pdf$/i, '').trim();

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Un texto que termina una frase: un punto, un signo de cierre de exclamación o de interrogación, y sus cierres. */
const SENTENCE_END = /[.!?…]["'”’»)\]]*$/u;

/**
 * Una prueba de los textos unidos de una clave de `JOINED_KEYS`: ¿`text` empieza donde empieza un párrafo (o línea),
 * cruza al siguiente solo donde la página partió una frase (el párrafo que cruza no termina una frase) y termina donde
 * termina otro o donde termina una frase? Así un lector puede unir lo que la página partió, pero no pegar dos párrafos
 * ni el final de uno con el principio del siguiente.
 * @param {string[]} entries los párrafos (o líneas) limpios de la clave, en orden
 */
function joinedSpans(entries) {
  const joined = entries.join(' ');
  const starts = [];
  const ends = [];
  let at = 0;
  for (const entry of entries) { starts.push(at); at += entry.length; ends.push(at); at += 1; }
  return text => starts.some((start, i) => {
    if (!joined.startsWith(text, start)) return false;
    const end = start + text.length;
    if (end <= ends[i]) return false;
    // Cada párrafo que el texto cruza tiene que seguir en el siguiente: no termina una frase.
    for (let k = i; k < entries.length && ends[k] < end; k += 1) if (SENTENCE_END.test(entries[k])) return false;
    return ends.includes(end) || SENTENCE_END.test(text);
  });
}

/**
 * Los textos de una ficha que no se encuentran en su página bajada, con lo que cada uno es.
 * @param {Record<string, any>} record la ficha armada
 * @param {Record<string, unknown>} row la fila tal como se bajó
 * @param {Record<string, any>} settings la configuración de la marca
 * @returns {{ field: string, text: string }[]}
 */
export function proveOrigin(record, row, settings) {
  const page = pageText(row);
  const joined = [...JOINED_KEYS].map(key => joinedSpans(listOf(row?.[key]).map(clean).filter(Boolean)));
  const found = text => foundIn(page, text) || (typeof text === 'string' && text !== '' && joined.some(spans => spans(text)));
  const failures = [];
  const check = (field, text, ok) => { if (typeof text === 'string' && !ok) failures.push({ field, text }); };

  // El código: de la página, o el que la configuración da para esta página.
  const settingsCodes = Object.entries(settings.modelByUrl ?? {}).filter(([address]) => pageAddress(address) === pageAddress(record.source?.url)).map(([, code]) => code);
  if (record.model !== undefined) check('el código', record.model, found(record.model) || settingsCodes.includes(record.model));

  // El nombre: de la página; o lo de la página, o el sustantivo de una categoría de la configuración, seguido del código.
  const nouns = new Set(Object.values(settings.categories ?? {}).filter(entry => entry && typeof entry === 'object' && entry.noun).map(entry => entry.noun));
  const name = String(record.name ?? '');
  const suffix = record.model !== undefined ? ` ${record.model}` : null;
  const base = suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : null;
  // El sustantivo de `nouns` para este producto vale si está en su página, sin distinguir mayúsculas.
  const ownNoun = byCodeOrPage(settings.nouns, record.model, record.source?.url);
  const lowerPage = page.toLocaleLowerCase('es');
  const ownNounFound = typeof ownNoun === 'string' && base === ownNoun && foundIn(lowerPage, ownNoun.toLocaleLowerCase('es'));
  check('el nombre', record.name, found(name) || (base !== null && (found(base) || nouns.has(base) || ownNounFound)));

  check('la descripción', record.description, found(record.description));
  listOf(record.characteristics).forEach((text, i) => check(`la característica ${i + 1}`, text, found(text)));
  // Una especificación: su nombre y su valor, cada uno de la página y los dos de una misma fila de la tabla.
  const rows = listOf(row?.specs).filter(item => item && typeof item === 'object').map(item => [clean(item.name), clean(item.value)]);
  for (const spec of listOf(record.specifications)) {
    const [nameFound, valueFound] = [found(spec.name), found(spec.value)];
    check(`el nombre de la especificación «${spec.name}»`, spec.name, nameFound);
    check(`el valor de la especificación «${spec.name}»`, spec.value, valueFound);
    if (nameFound && valueFound) {
      const paired = rows.some(([rowName, rowValue]) => foundIn(rowName, spec.name) && foundIn(rowValue, spec.value));
      check(`la especificación «${spec.name}» (su nombre y su valor de una misma fila)`, `${spec.name}: ${spec.value}`, paired);
    }
  }
  listOf(record.standards).forEach((standard, i) => check(`la norma ${i + 1}`, standard.text, found(standard.text)));

  // Una variante: su etiqueta de la página o del diccionario, su código como etiqueta, o una de esas con su código entre
  // paréntesis; su código, de la página. Con código, las dos de una misma opción: la etiqueta es la publicada en la
  // opción de ese código, la que el diccionario da para ella, o el código.
  const dictionary = settings.variantLabels ?? {};
  const shownLabels = new Set(Object.values(dictionary));
  const options = listOf(row?.variants).filter(item => item && typeof item === 'object').map(item => [clean(item.label), clean(item.code)]);
  listOf(record.variants).forEach((variant, i) => {
    const code = variant.manufacturerCode;
    const plain = label => found(label) || shownLabels.has(label) || (code !== undefined && label === code);
    const withCode = code !== undefined && String(variant.label).endsWith(` (${code})`) ? String(variant.label).slice(0, -` (${code})`.length) : null;
    const labelFound = plain(variant.label) || (withCode !== null && plain(withCode));
    check(`la variante ${i + 1}`, variant.label, labelFound);
    if (code === undefined) return;
    const codeFound = found(code);
    check(`el código de la variante ${i + 1}`, code, codeFound);
    if (!labelFound || !codeFound) return;
    const label = withCode ?? String(variant.label);
    const paired = label === code || options.some(([optionLabel, optionCode]) => foundIn(optionCode, code)
      && (foundIn(optionLabel, label) || (Object.hasOwn(dictionary, optionLabel) && dictionary[optionLabel] === label)));
    check(`la variante ${i + 1} (su etiqueta y su código de una misma opción)`, `${label} · ${code}`, paired);
  });

  // Un documento: la etiqueta de la configuración (con el nombre de la página en la de varios), la de la página si la
  // configuración las admite, o la de la página del producto, que enlaza esa página.
  const addresses = [row?.url, ...listOf(row?.documents).map(document => document?.url)].map(textOf).filter(Boolean);
  const listed = url => addresses.some(address => samePage(address, url) || samePage(fixAddress(address), url));
  const labels = settings.documentLabels;
  const several = labels ? new RegExp(`^${escape(labels.several).replace(escape(DOCUMENT_NAME_MARK), '(.+)')}$`) : null;
  listOf(record.documents).forEach((document, i) => {
    const label = String(document.label ?? '');
    const named = several?.exec(label);
    const ok = (label === PRODUCT_PAGE_LABEL && document.url === record.source?.url)
      || (labels && label === labels.one)
      || (named && (found(named[1]) || named[1] === fileName(textOf(document.url))))
      || (settings.documentLabelsAsPublished === true && found(label));
    check(`el documento ${i + 1}`, document.label, Boolean(ok));
    check(`la dirección del documento ${i + 1}`, document.url, listed(document.url));
  });

  // El texto alternativo de la foto es el nombre, cortado.
  if (record.image) check('el texto alternativo de la foto', record.image.alt, typeof record.image.alt === 'string' && record.image.alt !== '' && name.startsWith(record.image.alt));
  return failures;
}
