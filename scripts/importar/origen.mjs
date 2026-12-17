// La prueba de origen: cada texto de una ficha importada que se supone del fabricante está en la página bajada de ese
// producto. Es lo que hace comprobable la primera ley del importador (nada se inventa y nada se reescribe) sin que nadie
// lea las fichas una por una. Es pura.
//
// Cómo prueba: el texto de la página sale solo de las claves de la fila que guardan el texto del fabricante (`PAGE_KEYS`:
// el título, los códigos, las migas, las categorías, el resumen, la descripción, las características, la tabla, las
// etiquetas y los códigos de las variantes, las normas, el empaque y las etiquetas de los documentos), de la fila bajada
// (no de la que devuelve el lector de la marca), cada texto limpio como lo limpia el importador (`readText`, texto.mjs).
// Nunca de lo que escribió el programa de descarga (`notes`, `raw`, `url`, `fetchedAt`, `brandId`, `lang`, `status`) ni
// de las fotos. La página son piezas: una fila de la tabla (su nombre y su valor), una norma, cada línea del resumen,
// cada párrafo de la descripción, cada línea de las características, una etiqueta… Una línea (o un párrafo) que sigue la
// frase que la página partió (`continuesLine`, texto.mjs: la anterior no termina una frase y esta empieza con minúscula,
// o la anterior termina abierta, en una coma o en «de») no es una pieza sola: va unida a la línea donde empieza su
// frase, y la anterior tampoco es una pieza sola. Un texto de la ficha es una de estas, y nada más:
//   - una pieza entera;
//   - frases enteras y seguidas de una pieza: empieza donde empieza la pieza o una frase, y termina donde termina la
//     pieza o una frase (`sentenceEndsAt`, texto.mjs: «.», «!» o «?» seguido de un espacio; nunca el punto de «3.5», el
//     de una abreviatura de hasta tres letras como «p.» o «No.», unos puntos suspensivos, ni una pregunta que sigue en
//     la misma pieza);
//   - el campo entero de una pieza después de su «:», si su rótulo no lleva una negación («Uso: No apto para…» da «No
//     apto para…», entero; «No recomendado para: soldadura» no da «soldadura»);
//   - una norma: también un elemento entero de una fila de normas de la configuración (`normSpecs`), partida en sus comas;
//   - líneas o párrafos seguidos del resumen, de la descripción o de las características, unidos con un espacio: el
//     texto empieza donde empieza uno que no sigue la frase del anterior y termina donde termina uno que no sigue en el
//     próximo, o donde la página termina una frase. Las líneas del resumen se unen siempre (son un solo texto que la
//     página parte en líneas); dos párrafos de la descripción o dos líneas de las características, solo donde la página
//     partió una frase (el que se cruza no termina una frase).
// Ningún texto se encuentra pegando dos claves, ni el final de una pieza con el principio de otra, ni cortando una
// pieza a media frase. Una especificación se prueba como par (su nombre y su valor son el nombre y el valor enteros de
// una misma fila de la tabla) y una variante también (su etiqueta es la etiqueta entera de la opción de su código).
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
import { continuesLine, lineGroups, negates, readLines, readText, sentenceEndsAt, sentenceStartsAt } from './texto.mjs';

/** La etiqueta del último documento de cada ficha: la página del producto en el sitio del fabricante. */
export const PRODUCT_PAGE_LABEL = 'Página del producto en el sitio del fabricante';

/** Las claves de la fila que guardan el texto de la página del fabricante; las demás nunca se leen. */
export const PAGE_KEYS = Object.freeze(['title', 'codes', 'breadcrumbs', 'categories', 'summary', 'description', 'features', 'specs', 'variants', 'norms', 'packaging', 'documents']);
/** Las claves cuyos párrafos o líneas seguidos pueden ir unidos con un espacio (`joinedSpans`); las del resumen, siempre. */
const JOINED_KEYS = Object.freeze(['summary', 'description', 'features']);
/** De los objetos de estas claves, solo se leen estos campos (cada uno, una pieza aparte). */
const PIECE_FIELDS = Object.freeze({ codes: ['label', 'value'], specs: ['name', 'value'], variants: ['label', 'code'], documents: ['label'] });

/** Un texto de la fila, limpio; '' si no es un texto. */
const clean = value => (typeof value === 'string' ? readText(value).text : '');
/**
 * Las líneas de una clave de `JOINED_KEYS`, limpias y en orden: cada línea del resumen; cada párrafo de la descripción o
 * línea de las características ('' la vacía o la que no se puede usar, que corta una frase partida).
 */
const linesOf = (row, key) => (key === 'summary' ? readLines(row?.summary) : listOf(row?.[key]).map(clean));
/** Las líneas de una clave sin las vacías, cada una con si sigue la frase que la página partió en la anterior. */
const entriesOf = (row, key) => {
  const lines = linesOf(row, key);
  return lines.flatMap((text, i) => (text ? [{ text, continues: i > 0 && continuesLine(lines[i - 1], text) }] : []));
};

/**
 * Las piezas de texto de una página bajada, cada una limpia: una por texto de cada clave de `PAGE_KEYS` (cada línea del
 * resumen, cada párrafo de la descripción y cada línea de las características, una pieza aparte).
 * @param {Record<string, unknown>} row la fila tal como se bajó
 * @returns {string[]}
 */
export function pagePieces(row) {
  const pieces = [];
  for (const key of PAGE_KEYS) {
    // Una línea que sigue la frase que la página partió no es una pieza sola: va unida a la línea donde empieza su frase.
    if (JOINED_KEYS.includes(key)) { pieces.push(...lineGroups(linesOf(row, key)).map(group => group.text)); continue; }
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

/** Un párrafo que termina una frase: un punto, un signo de cierre de exclamación o de interrogación, o «…», y sus cierres. */
const ENDS_SENTENCE = /[.!?…]["'”’»)\]]*$/u;

/**
 * ¿Es `text` frases enteras y seguidas de `piece`? Empieza donde empieza la pieza o una frase (`sentenceStartsAt`), y
 * termina donde termina la pieza o una frase (`sentenceEndsAt`: nunca en el punto de una cifra o de una abreviatura,
 * en unos puntos suspensivos ni en una pregunta que sigue). Una pieza entera también lo es.
 */
export function wholeSentencesOf(piece, text) {
  if (!text) return false;
  for (let at = piece.indexOf(text); at !== -1; at = piece.indexOf(text, at + 1)) {
    const end = at + text.length;
    if (sentenceStartsAt(piece, at) && (end === piece.length || sentenceEndsAt(piece, end))) return true;
  }
  return false;
}

/**
 * Los campos de una pieza después de su «:» (seguido de un espacio): «Uso: No apto para…» da «No apto para…». Un campo
 * es entero solo si su rótulo (lo de antes del «:», desde donde empieza su frase) no lleva una negación (`negates`): de
 * «No recomendado para: soldadura» o «No cumple: NORMA 1», lo de después del «:» solo no dice lo que dice la página.
 */
const fieldsOf = piece => [...piece.matchAll(/:\s+/gu)].flatMap(match => {
  const colon = /** @type {number} */ (match.index);
  const label = piece.slice(lastSentenceStart(piece, colon), colon);
  const field = piece.slice(colon + match[0].length).trim();
  return field && !negates(label) ? [field] : [];
});
/** Dónde empieza la frase de `piece` que llega hasta `index`. */
function lastSentenceStart(piece, index) {
  let start = 0;
  for (const space of piece.slice(0, index).matchAll(/\s+/gu)) {
    const at = /** @type {number} */ (space.index) + space[0].length;
    if (sentenceStartsAt(piece, at)) start = at;
  }
  return start;
}

/**
 * ¿Es `text` una pieza entera de la página, frases enteras de una pieza, o el campo entero de una pieza después de su
 * «:»? Es lo único que el importador (o el lector de una marca) puede tomar de una sola pieza: nunca un corte a media
 * frase («apto para…» de «No apto para…», «Grande» de «Extra Grande»).
 * @param {string[]} pieces las piezas de la página (`pagePieces`)
 */
export function wholeIn(pieces, text) {
  if (typeof text !== 'string' || !text) return false;
  return pieces.some(piece => piece === text || wholeSentencesOf(piece, text) || fieldsOf(piece).includes(text));
}

/**
 * Una prueba de los textos unidos de una clave de `JOINED_KEYS`: ¿`text` empieza donde empieza un párrafo (o línea) que
 * no sigue la frase del anterior, cruza al siguiente y termina donde termina uno que no sigue en el próximo, o donde la
 * página termina una frase (`sentenceEndsAt`: nunca en el punto de una cifra o de una abreviatura, en unos puntos
 * suspensivos ni en una pregunta que sigue)? En la descripción y en las características, además, solo cruza donde la
 * página partió una frase (el párrafo que cruza no termina una frase); las líneas del resumen son un solo texto que la
 * página parte en líneas, y se cruzan siempre. Así un lector puede unir lo que la página partió, pero no pegar dos
 * párrafos, ni el final de uno con el principio del siguiente, ni empezar o terminar a media frase.
 * @param {{ text: string, continues: boolean }[]} entries los párrafos (o líneas) limpios de la clave, en orden
 * @param {boolean} anyLine se cruza cualquier línea (el resumen)
 */
function joinedSpans(entries, anyLine) {
  const texts = entries.map(entry => entry.text);
  const joined = texts.join(' ');
  const starts = [];
  const ends = [];
  let at = 0;
  for (const text of texts) { starts.push(at); at += text.length; ends.push(at); at += 1; }
  // Donde termina una línea que no sigue en la próxima: ahí termina una pieza.
  const pieceEnds = new Set(ends.filter((_, i) => !entries[i + 1]?.continues));
  return text => starts.some((start, i) => {
    if (entries[i].continues || !joined.startsWith(text, start)) return false;
    const end = start + text.length;
    if (end <= ends[i]) return false;
    // Cada párrafo que el texto cruza tiene que seguir en el siguiente: no termina una frase.
    if (!anyLine) for (let k = i; k < texts.length && ends[k] < end; k += 1) if (ENDS_SENTENCE.test(texts[k])) return false;
    return pieceEnds.has(end) || sentenceEndsAt(joined, end);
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
  const pieces = pagePieces(row);
  const page = pieces.join('\n');
  const joined = JOINED_KEYS.map(key => joinedSpans(entriesOf(row, key), key === 'summary'));
  const found = text => wholeIn(pieces, text) || (typeof text === 'string' && text !== '' && joined.some(spans => spans(text)));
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
  // Una especificación: su nombre y su valor son el nombre y el valor enteros de una misma fila de la tabla.
  const rows = listOf(row?.specs).filter(item => item && typeof item === 'object').map(item => [clean(item.name), clean(item.value)]);
  for (const spec of listOf(record.specifications)) {
    const [nameFound, valueFound] = [rows.some(([rowName]) => rowName === spec.name), rows.some(([, rowValue]) => rowValue === spec.value)];
    check(`el nombre de la especificación «${spec.name}»`, spec.name, nameFound);
    check(`el valor de la especificación «${spec.name}»`, spec.value, valueFound);
    if (nameFound && valueFound) {
      const paired = rows.some(([rowName, rowValue]) => rowName === spec.name && rowValue === spec.value);
      check(`la especificación «${spec.name}» (su nombre y su valor de una misma fila)`, `${spec.name}: ${spec.value}`, paired);
    }
  }
  // Una norma: una pieza entera, o un elemento entero (partido en sus comas) de una fila de normas de la configuración.
  const normRows = new Set(listOf(settings.normSpecs));
  const normItems = new Set(rows.filter(([rowName]) => normRows.has(rowName)).flatMap(([, value]) => value.split(',').map(part => part.trim()).filter(Boolean)));
  listOf(record.standards).forEach((standard, i) => check(`la norma ${i + 1}`, standard.text, found(standard.text) || normItems.has(standard.text)));

  // Una variante: su etiqueta es la etiqueta entera de una opción de la página, la del diccionario, su código, o una de
  // esas con su código entre paréntesis; su código, el código entero de una opción. Con código, las dos de una misma
  // opción: la etiqueta es la publicada en la opción de ese código, la que el diccionario da para ella, o el código.
  const dictionary = settings.variantLabels ?? {};
  const shownLabels = new Set(Object.values(dictionary));
  const options = listOf(row?.variants).filter(item => item && typeof item === 'object').map(item => [clean(item.label), clean(item.code)]);
  listOf(record.variants).forEach((variant, i) => {
    const code = variant.manufacturerCode;
    const plain = label => options.some(([optionLabel]) => optionLabel !== '' && optionLabel === label) || shownLabels.has(label) || (code !== undefined && label === code);
    const withCode = code !== undefined && String(variant.label).endsWith(` (${code})`) ? String(variant.label).slice(0, -` (${code})`.length) : null;
    const labelFound = plain(variant.label) || (withCode !== null && plain(withCode));
    check(`la variante ${i + 1}`, variant.label, labelFound);
    if (code === undefined) return;
    const codeFound = options.some(([, optionCode]) => optionCode !== '' && optionCode === code);
    check(`el código de la variante ${i + 1}`, code, codeFound);
    if (!labelFound || !codeFound) return;
    const label = withCode ?? String(variant.label);
    const paired = label === code || options.some(([optionLabel, optionCode]) => optionCode === code
      && (optionLabel === label || (Object.hasOwn(dictionary, optionLabel) && dictionary[optionLabel] === label)));
    check(`la variante ${i + 1} (su etiqueta y su código de una misma opción)`, `${label} · ${code}`, paired);
  });

  // Un documento: la etiqueta de la configuración (con el nombre de la página en la de varios), la de la página si la
  // configuración las admite, o la de la página del producto, que enlaza esa página.
  const addresses = [row?.url, ...listOf(row?.documents).map(document => document?.url)].map(textOf).filter(Boolean);
  const listed = url => addresses.some(address => samePage(address, url) || samePage(fixAddress(address), url));
  const labels = settings.documentLabels;
  const several = labels ? new RegExp(`^${escape(labels.several).replace(escape(DOCUMENT_NAME_MARK), '(.+)')}$`) : null;
  // El nombre publicado de un documento: su etiqueta entera, o sin su «.pdf» final.
  const documentLabels = listOf(row?.documents).filter(item => item && typeof item === 'object').map(item => clean(item.label)).filter(Boolean);
  const publishedName = name => documentLabels.some(published => published === name || published.replace(/\.pdf$/i, '').trim() === name);
  listOf(record.documents).forEach((document, i) => {
    const label = String(document.label ?? '');
    const named = several?.exec(label);
    const ok = (label === PRODUCT_PAGE_LABEL && document.url === record.source?.url)
      || (labels && label === labels.one)
      || (named && (publishedName(named[1]) || named[1] === fileName(textOf(document.url))))
      || (settings.documentLabelsAsPublished === true && documentLabels.includes(label));
    check(`el documento ${i + 1}`, document.label, Boolean(ok));
    check(`la dirección del documento ${i + 1}`, document.url, listed(document.url));
  });

  // El texto alternativo de la foto es el nombre, cortado.
  if (record.image) check('el texto alternativo de la foto', record.image.alt, typeof record.image.alt === 'string' && record.image.alt !== '' && name.startsWith(record.image.alt));
  return failures;
}
