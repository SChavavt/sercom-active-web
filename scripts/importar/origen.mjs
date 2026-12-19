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
// cada línea de un párrafo de la descripción, cada línea de las características, una etiqueta… y, con `titleSeparator`,
// cada pieza del título que el fabricante escribe en piezas (`titlePieces`). Una línea que sigue la
// frase que la página partió (`continuesLine`, texto.mjs: la anterior no termina una frase y termina en una coma, en
// «:», en un artículo, una preposición, una conjunción o una negación, o las dos están en mayúsculas) no es una pieza
// sola: va unida a la línea donde empieza su frase (`lineGroups`), y la anterior tampoco es una pieza sola. Una línea
// vacía, o solo una viñeta, corta: nada se une por encima de ella. Una línea que la configuración dice rota
// (`brokenTexts`, por la huella de la línea limpia) no da ninguna pieza: ni ella, ni la frase que la une a otra. Un texto
// de la ficha es una de estas, y nada más:
//   - una pieza entera;
//   - frases enteras y seguidas de una pieza: empieza donde empieza la pieza o una frase, y termina donde termina la
//     pieza o una frase (`sentenceEndsAt`, texto.mjs: «.», «!» o «?» y lo que empieza otra frase; nunca el punto de
//     «3.5», el de una abreviatura de la lista como «p.», «No.» o «aprox.», unos puntos suspensivos, ni una pregunta
//     seguida de su respuesta negativa);
//   - el campo entero de una pieza después de su «:», si su rótulo (desde donde empieza su frase) no lleva una negación
//     («Uso: No apto para…» da «No apto para…», entero; «No recomendado para: soldadura» no da «soldadura»);
//   - una norma: también un elemento entero de una fila de normas de la configuración (`normSpecs`), partida en sus comas;
//   - frases enteras de piezas seguidas de un mismo texto del resumen o de un mismo párrafo de la descripción, unidas
//     con un espacio, solo donde la primera termina una frase del texto unido y nada las separa (`groupsFlow`): así se
//     escribe una descripción de varias líneas. Dos párrafos de la descripción o dos líneas de las características nunca
//     se unen si la página no partió ahí una frase.
// Ningún texto se encuentra pegando dos claves, ni el final de una pieza con el principio de otra, ni cortando una
// pieza a media frase. Una especificación se prueba como par (su nombre y su valor son el nombre y el valor enteros de
// una misma fila de la tabla) y una variante también (su etiqueta es la etiqueta entera de la opción de su código).
//
// Las piezas que no son del fabricante se excusan una por una y nada más (la misma lista que «Lo único que se excusa»
// en docs/importar-un-catalogo.md): el código que la configuración da a la página (`modelByUrl`), el código agregado al
// nombre y el punto final de la línea que da el nombre, el sustantivo de una categoría de la configuración o el del
// producto en `nouns` (que tiene que estar en su página, también en una línea que la configuración dice rota, o en una
// página hermana, sin distinguir mayúsculas), una etiqueta del diccionario de variantes, un código usado como etiqueta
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
import { brokenTextsFor, textChecksum } from './contenido.mjs';
import { bulletJoins, groupsFlow, isHeading, joinOptions, lineGroups, negates, readText, sentenceEndsAt, sentenceStartsAt, textLines } from './texto.mjs';

/** La etiqueta del último documento de cada ficha: la página del producto en el sitio del fabricante. */
export const PRODUCT_PAGE_LABEL = 'Página del producto en el sitio del fabricante';

/** Las claves de la fila que guardan el texto de la página del fabricante; las demás nunca se leen. */
export const PAGE_KEYS = Object.freeze(['title', 'codes', 'breadcrumbs', 'categories', 'summary', 'description', 'features', 'specs', 'variants', 'norms', 'packaging', 'documents']);
/** Las claves cuyas líneas seguidas pueden ir unidas: las de una frase que la página partió, y las de un mismo texto. */
const JOINED_KEYS = Object.freeze(['summary', 'description', 'features']);
/** De los objetos de estas claves, solo se leen estos campos (cada uno, una pieza aparte). */
const PIECE_FIELDS = Object.freeze({ codes: ['label', 'value'], specs: ['name', 'value'], variants: ['label', 'code'], documents: ['label'] });

/** Un texto de la fila, limpio; '' si no es un texto. */
const clean = value => (typeof value === 'string' ? readText(value).text : '');
/**
 * Las líneas de una clave de `JOINED_KEYS`, limpias y en orden ('' la vacía, la que es solo una viñeta o la que no se
 * puede usar, que cortan una frase partida): cada línea del resumen y de cada párrafo de la descripción (`textLines`,
 * como las lee la descripción), y cada línea de las características, entera (como la lee `characteristicsOf`).
 */
const linesOf = (row, key, settings = {}) => (key === 'summary' ? textLines(row?.summary)
  : key === 'description' ? listOf(row?.description).flatMap(textLines).flatMap(line => (settings.descriptionLines === true && isHeading(line) ? ['', line, ''] : [line]))
    : listOf(row?.[key]).map(clean));
/**
 * Dónde empieza cada texto de una clave en sus líneas (`linesOf`): ahí no sigue el texto de la línea anterior. Con
 * `descriptionLines`, la descripción es un solo texto: sus encabezados, entre dos líneas vacías, la parten en secciones.
 */
const textStarts = (row, key, settings = {}) => {
  if (key === 'description' && settings.descriptionLines === true) return new Set([0]);
  if (key !== 'description') return key === 'summary' ? new Set([0]) : new Set(listOf(row?.[key]).map((_, i) => i));
  const starts = new Set();
  let at = 0;
  for (const value of listOf(row?.description)) { starts.add(at); at += textLines(value).length; }
  return starts;
};

/**
 * Los grupos de líneas de cada clave de `JOINED_KEYS` (`lineGroups`): cada uno una pieza, salvo el roto; y las frases
 * que siguen de un grupo al siguiente dentro de un mismo texto (`groupsFlow`), unidas con un espacio.
 * @param {(line: string) => boolean} isBroken
 * @returns {{ pieces: string[], runs: string[] }}
 */
function joinedPieces(row, isBroken, settings = {}) {
  const pieces = [];
  const runs = [];
  for (const key of JOINED_KEYS) {
    const starts = textStarts(row, key, settings);
    // Con `bulletItems`, las características de una lista con viñetas se agrupan por sus viñetas, como las escribe
    // `characteristicsOf`.
    const joins = key === 'features' && settings.bulletItems === true ? bulletJoins(listOf(row?.features)) : undefined;
    const groups = lineGroups(linesOf(row, key, settings), isBroken, joins, joinOptions(settings));
    let run = [];
    groups.forEach((group, i) => {
      if (!group.broken) pieces.push(group.text);
      run.push(group.text);
      const next = groups[i + 1];
      if (next && !starts.has(next.first) && groupsFlow(group, next)) return;
      if (run.length > 1 && !group.broken) runs.push(run.join(' '));
      run = [];
    });
  }
  return { pieces, runs };
}

/**
 * Las piezas de texto de una página bajada, cada una limpia: una por texto de cada clave de `PAGE_KEYS`, y las líneas
 * del resumen, de la descripción y de las características en sus grupos (`lineGroups`). Sin las que la configuración
 * dice rotas (`isBroken`).
 * @param {Record<string, unknown>} row la fila tal como se bajó
 * @param {(line: string) => boolean} [isBroken]
 * @param {Record<string, any>} [settings] la configuración de la marca (`bulletItems`, `descriptionLines`)
 * @returns {string[]}
 */
export function pagePieces(row, isBroken = () => false, settings = {}) {
  const pieces = [];
  for (const key of PAGE_KEYS) {
    if (key === 'summary') pieces.push(...joinedPieces(row, isBroken, settings).pieces);
    if (JOINED_KEYS.includes(key)) continue;
    const value = row?.[key];
    const items = Array.isArray(value) ? value : [value];
    const fields = PIECE_FIELDS[key];
    const texts = fields
      ? items.flatMap(item => (item && typeof item === 'object' && !Array.isArray(item) ? fields.map(field => clean(item[field])) : []))
      : items.map(clean);
    pieces.push(...texts.filter(text => text && !isBroken(text)));
  }
  return pieces;
}

/**
 * Las piezas del título de una página cuyo fabricante lo escribe en piezas separadas por un mismo texto
 * (`titleSeparator` de la configuración, como « - » en «código - nombre - rasgo»): cada pieza del título partido en el
 * separador; y, si el título empieza con el código del producto seguido de un espacio o del separador (también sin uno
 * de sus espacios, nunca sin los dos: «SIN-1 -Nombre», «SIN-1- Nombre», «SIN-1 Nombre»), lo que sigue después, partido
 * igual. Sin la clave, ninguna: el título entero ya es una pieza. Así un lector puede partir el título en los
 * separadores del fabricante, y nada más: dos piezas pegadas o una pieza cortada no están en la página.
 * @param {Record<string, unknown>} row la fila tal como se bajó
 * @param {Record<string, any>} settings
 * @param {string | undefined} model el código de la ficha
 * @returns {string[]}
 */
export function titlePieces(row, settings, model) {
  const separator = settings?.titleSeparator;
  if (typeof separator !== 'string' || separator.trim() === '') return [];
  const title = clean(row?.title);
  const parts = text => text.split(separator).map(part => part.trim()).filter(Boolean);
  const out = parts(title);
  if (typeof model === 'string' && model !== '' && title.startsWith(model)) {
    const rest = title.slice(model.length);
    const mark = escape(separator.trim());
    const after = new RegExp(`^(?:\\s+(?:${mark}\\s*)?|${mark}\\s+)`, 'u').exec(rest);
    if (after) out.push(...parts(rest.slice(after[0].length)));
  }
  return [...new Set(out)];
}

/**
 * Cada línea de una página bajada, limpia, para buscar en ella las huellas de `brokenTexts`: las líneas del resumen, de
 * la descripción y de las características (`linesOf`) y los textos de las demás claves.
 * @param {Record<string, unknown>} row la fila tal como se bajó
 * @returns {string[]}
 */
export function pageLines(row) {
  return [...JOINED_KEYS.flatMap(key => linesOf(row, key)), ...pagePieces({ ...row, summary: '', description: [], features: [] })].filter(Boolean);
}

/**
 * El texto de una página bajada: sus piezas (`pagePieces`), una por línea. Un texto de la ficha es de una sola línea,
 * así que nunca se encuentra pegando dos piezas.
 * @param {Record<string, unknown>} row la fila tal como se bajó
 */
export function pageText(row) {
  return pagePieces(row).join('\n');
}

/**
 * Las páginas hermanas de cada fila: las de lo bajado que llevan, entre sus categorías del fabricante, la última de esa
 * fila (las otras páginas de su familia). Devuelve, para una fila, el texto de cada hermana (`pageText`) en minúsculas.
 * @param {Record<string, unknown>[]} rows las filas bajadas, como se bajaron
 * @returns {(row: Record<string, unknown>) => string[]}
 */
export function siblingTexts(rows) {
  const byCategory = new Map();
  const texts = new Map();
  for (const row of rows) {
    for (const category of new Set(listOf(row?.categories).filter(value => typeof value === 'string'))) {
      if (!byCategory.has(category)) byCategory.set(category, []);
      byCategory.get(category).push(row);
    }
  }
  const textOfRow = row => {
    if (!texts.has(row)) texts.set(row, pageText(row).toLocaleLowerCase('es'));
    return texts.get(row);
  };
  return row => {
    const last = listOf(row?.categories).filter(value => typeof value === 'string').at(-1);
    return last === undefined ? [] : (byCategory.get(last) ?? []).filter(other => other !== row).map(textOfRow);
  };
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
 * Los textos de una ficha que no se encuentran en su página bajada, con lo que cada uno es.
 * @param {Record<string, any>} record la ficha armada
 * @param {Record<string, unknown>} row la fila tal como se bajó
 * @param {Record<string, any>} settings la configuración de la marca
 * @param {string[]} [siblings] el texto de las páginas hermanas (`siblingTexts`), en minúsculas: solo para el sustantivo
 *   de la configuración
 * @returns {{ field: string, text: string }[]}
 */
export function proveOrigin(record, row, settings, siblings = []) {
  // Una línea que la configuración dice rota en esta página no prueba nada: ni sola ni unida a otra.
  const broken = brokenTextsFor(settings, record.model, record.source?.url);
  const isBroken = line => broken.size > 0 && broken.has(textChecksum(line));
  const pieces = [...pagePieces(row, isBroken, settings), ...titlePieces(row, settings, record.model).filter(piece => !isBroken(piece))];
  const page = pieces.join('\n');
  const { runs } = joinedPieces(row, isBroken, settings);
  const found = text => wholeIn(pieces, text) || (typeof text === 'string' && text !== '' && runs.some(run => wholeSentencesOf(run, text)));
  const failures = [];
  const check = (field, text, ok) => { if (typeof text === 'string' && !ok) failures.push({ field, text }); };

  // El código: de la página, o el que la configuración da para esta página.
  const settingsCodes = Object.entries(settings.modelByUrl ?? {}).filter(([address]) => pageAddress(address) === pageAddress(record.source?.url)).map(([, code]) => code);
  if (record.model !== undefined) check('el código', record.model, found(record.model) || settingsCodes.includes(record.model));

  // El nombre: de la página; o lo de la página, o el sustantivo de una categoría de la configuración, seguido del código.
  const nouns = new Set(Object.values(settings.categories ?? {}).filter(entry => entry && typeof entry === 'object' && entry.noun).map(entry => entry.noun));
  // El sustantivo de la configuración para este producto (`nouns`, `nounsBeforeName`) vale si está en su página o en una
  // de sus páginas hermanas (`siblings`, en minúsculas), sin distinguir mayúsculas. En su página cuenta también una línea
  // que la configuración dice rota, como en las páginas hermanas: esa línea no se publica, pero dice qué es el producto.
  const lowerPage = (broken.size ? [...pagePieces(row, () => false, settings), ...titlePieces(row, settings, record.model)].join('\n') : page).toLocaleLowerCase('es');
  const nounFound = noun => typeof noun === 'string' && [lowerPage, ...siblings].some(text => foundIn(text, noun.toLocaleLowerCase('es')));
  const before = byCodeOrPage(settings.nounsBeforeName, record.model, record.source?.url);
  const fullName = String(record.name ?? '');
  const withBefore = typeof before === 'string' && fullName.startsWith(`${before} `) && nounFound(before);
  const name = withBefore ? fullName.slice(before.length + 1) : fullName;
  const suffix = record.model !== undefined ? ` ${record.model}` : null;
  const base = suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : null;
  const ownNoun = byCodeOrPage(settings.nouns, record.model, record.source?.url);
  const ownNounFound = typeof ownNoun === 'string' && base === ownNoun && nounFound(ownNoun);
  // Un nombre (o su principio) es también un texto de la página sin su punto final: un nombre no termina en «.».
  const foundName = text => found(text) || found(`${text}.`);
  check('el nombre', record.name, foundName(name) || (base !== null && (foundName(base) || (!withBefore && (nouns.has(base) || ownNounFound)))));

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
