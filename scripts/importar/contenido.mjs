// El texto de una ficha importada: la descripción, las características, las especificaciones y las normas, tomados de
// la fila bajada (ya leída por el lector de la marca, si tiene uno) como los publica el fabricante, o nada. Es puro.
//
// Cada texto pasa, en este orden: la reparación de los caracteres rotos (si no se puede reparar entero, no se usa), la
// limpieza permitida (texto.mjs), un texto que la configuración dice roto en la página del fabricante (`brokenTexts`),
// el código de la página (no es texto: se deja fuera), las reglas del sitio con las
// mismas funciones que usa el validador para ese campo, el inglés y los límites del contrato (importados de
// src/lib/catalog-policy.mjs). Lo que no pasa se deja fuera y se cuenta en el informe por campo y por regla, una vez,
// bajo la primera regla que lo detiene. De las características, las especificaciones y las normas se cuentan también
// las líneas leídas y las escritas (`tally`): las leídas son las escritas más las que se dejaron fuera. Las leídas de
// las normas incluyen las designaciones de las filas de normas de la tabla (`included`), y las características que la
// configuración no lee (`features: false`) se cuentan aparte (`unread`).
import { createHash } from 'node:crypto';
import { cleanQuery, normalizeText } from '../../src/lib/text.mjs';
import { MAX_IMPORTED_CHARACTERISTICS, MAX_SPECIFICATION_NAME_LENGTH, MAX_SPECIFICATION_VALUE_LENGTH, MAX_SPECIFICATIONS, MAX_STANDARD_LENGTH, MAX_STANDARDS } from '../../src/lib/catalog-policy.mjs';
import { listOf, pageAddress, textOf } from './entrada.mjs';
import { textFindings } from '../scan-dist.mjs';
import { bulletJoins, cleanLines, codeWordKey, groupsFlow, hasPageCode, isEnglish, joinOptions, lineGroups, modelKey, readText, repairText, sentenceEndsAt, textLines, textProblems, wordCount } from './texto.mjs';
import { formatCount } from '../../src/lib/pagination.mjs';

/** El largo máximo de la descripción de una ficha importada: sus frases enteras hasta ese largo. */
export const MAX_DESCRIPTION_LENGTH = 300;
/** El largo máximo de una característica. */
export const MAX_CHARACTERISTIC_LENGTH = 160;

/** Cuántos caracteres lee una persona en un texto (como los cuenta el validador: en NFC, uno por carácter). */
export const readLength = text => [...String(text).normalize('NFC')].length;

/** Cuenta las líneas leídas y escritas de un campo: las leídas son las escritas más las que se dejaron fuera. */
export function tallyText(report, field, { read = 0, written = 0 }) {
  const entry = report.tally.get(field) ?? { read: 0, written: 0 };
  report.tally.set(field, { read: entry.read + read, written: entry.written + written });
}

/**
 * Cuenta, entre las líneas leídas de un campo, las que no vienen de ese campo de la página (`what`, en singular y en
 * plural): el informe las nombra junto a las cuentas del campo, para que digan lo que incluyen.
 * @param {[string, string]} what
 */
export function tallyIncluded(report, field, what, n) {
  if (!n) return;
  report.included ??= new Map();
  const entry = report.included.get(field) ?? { what, count: 0 };
  report.included.set(field, { what, count: entry.count + n });
}

/** Cuenta las líneas bajadas de un campo que no se leen, con el motivo: el informe las dice en lugar de callarlas. */
export function tallyUnread(report, field, why, n) {
  if (!n) return;
  report.unread ??= new Map();
  const entry = report.unread.get(field) ?? { why, count: 0 };
  report.unread.set(field, { why, count: entry.count + n });
}

/** Cuenta un texto que se dejó fuera: por campo y regla, con hasta tres ejemplos. */
export function dropText(report, field, rule, example) {
  const key = `${field}\u0000${rule}`;
  if (!report.dropped.has(key)) report.dropped.set(key, { field, rule, count: 0, examples: [] });
  const entry = report.dropped.get(key);
  entry.count += 1;
  const text = String(example ?? '');
  if (text && entry.examples.length < 3 && !entry.examples.includes(text)) entry.examples.push(text);
}

/** La regla con que se cuenta un texto que la configuración dice roto en la página del fabricante (`brokenTexts`). */
export const BROKEN_TEXT_RULE = 'texto roto en la página del fabricante (brokenTexts)';
/** La huella de un texto limpio, como la escribe `brokenTexts` de la configuración. */
export const textChecksum = text => createHash('sha256').update(String(text), 'utf8').digest('hex');

/**
 * Las huellas de los textos que la configuración dice rotos en la página de un producto (`brokenTexts`): las de las
 * entradas que nombran su código o su página. Un texto roto (una palabra cortada y pegada) se deja fuera entero: no se
 * completa ni se corrige. La configuración lo nombra por su huella para no copiar el texto.
 * @returns {Set<string>}
 */
export function brokenTextsFor(settings, model, url) {
  const out = new Set();
  for (const entry of listOf(settings.brokenTexts)) {
    const mine = listOf(entry?.products).some(product => (String(product).startsWith('https://') ? pageAddress(product) === pageAddress(url) : model !== undefined && modelKey(product) === modelKey(model)));
    if (mine && typeof entry?.sha256 === 'string') out.add(entry.sha256);
  }
  return out;
}

/** La regla con que se cuenta un texto que la configuración dice en inglés (`englishTexts`). */
export const ENGLISH_TEXT_RULE = 'en inglés (englishTexts)';

/**
 * Las huellas de los textos que la configuración dice en inglés (`englishTexts`) para un producto: las de las entradas
 * sin `products` y las de las que nombran su código o su página. El sitio está en español: un texto en inglés (o una
 * lista con un elemento en inglés) se deja fuera entero, no se traduce ni se recorta. La configuración lo nombra por su
 * huella, como `brokenTexts`, para no copiar el texto.
 * @returns {Set<string>}
 */
export function englishTextsFor(settings, model, url) {
  const out = new Set();
  for (const entry of listOf(settings.englishTexts)) {
    const products = listOf(entry?.products);
    const mine = !products.length || products.some(product => (String(product).startsWith('https://') ? pageAddress(product) === pageAddress(url) : model !== undefined && modelKey(product) === modelKey(model)));
    if (mine && typeof entry?.sha256 === 'string') out.add(entry.sha256);
  }
  return out;
}

/** La regla del escáner con la que «100 %» se deja fuera cuando no es la composición de una lista cerrada de materiales. */
export const COMPOSITION_RULE = 'R-RULE-06, certificación o distintivo';
/** ¿Lleva el texto un «100 %» que el escáner no lee como la composición del producto (R-RULE-06)? */
export const compositionClaim = text => textFindings(String(text ?? ''))
  .some(finding => `${finding.id}, ${finding.title}` === COMPOSITION_RULE && /\b100\s?%/u.test(finding.found));
/**
 * Anota un producto que pierde un texto con «100 %» (la regla de la composición, R-RULE-06): el informe los lista por
 * código, para que alguien vea qué composición no se publica y decida si falta un material en la lista del escáner.
 */
export function noteComposition(report, note) {
  report.composition ??= [];
  if (!report.composition.some(item => item.url === note.url && item.field === note.field && item.text === note.text)) report.composition.push(note);
}

/** La regla con que se cuenta un texto de una página en inglés (`englishPages`). */
export const ENGLISH_PAGE_RULE = 'en inglés (la página está en inglés)';
/**
 * ¿Está en inglés la página bajada? Lo dicen su resumen o el primer párrafo de su descripción: los dos textos largos de
 * la página, donde `isEnglish` puede decirlo. Solo cuenta con `englishPages: true` en la configuración.
 * @param {any} raw la fila como se bajó
 */
export function englishPage(raw) {
  const [first] = Array.isArray(raw?.description) ? raw.description : [raw?.description];
  return isEnglish(String(raw?.summary ?? '')) || isEnglish(String(first ?? ''));
}

/** La regla con que se cuenta una descripción o una característica que nombra el código de otro producto de la marca. */
export const OTHER_MODEL_RULE = 'nombra otro modelo';
/**
 * Un código que se puede buscar como palabra entera: sin espacios, con una cifra, de tres caracteres o más; sus tramos,
 * de letras y cifras, unidos con «-», «/», «.» o «+» («44-118», «AL026GR/BK», «4500»).
 */
const CODE_WORD = /^(?=[^]*\p{N})(?=[^]{3})[\p{L}\p{N}]+(?:[-/.+][\p{L}\p{N}]+)*$/u;
/** Un código sin cifras, que solo se lee detrás de una palabra de `modelWords`: mayúsculas en tramos unidos con «-» («SIN-AB»). */
const CAPITALS_CODE = /^[\p{Lu}\p{N}]+(?:-[\p{Lu}\p{N}]+)+$/u;
/** Las palabras de un texto que pueden ser un código: el tramo entero y, en uno con «/», cada lado. */
const WORD = /[\p{L}\p{N}]+(?:[-/.+][\p{L}\p{N}]+)*/gu;
/** Los códigos que publica una fila bajada en sus campos de código: los de `codes` y los de sus variantes. */
export const rowCodes = row => [...listOf(row?.codes).map(code => code?.value), ...listOf(row?.variants).map(variant => variant?.code)]
  .map(value => readText(value).text).filter(Boolean);

/**
 * ¿Nombra un texto otro producto de la marca? Los códigos salen de los campos de código de lo bajado de la marca (nunca
 * del texto libre): una descripción copiada de otro producto lleva el código de ese otro («modelo SIN-118» en la página
 * de SIN-414). Devuelve, para la fila de un producto y su código, la función que da el primer código de otro producto
 * que el texto lleva como palabra entera (sin distinguir mayúsculas ni acentos), o '': los del producto mismo y los de
 * sus variantes no cuentan.
 * Con `modelWords` («modelo»), también un código que el texto presenta con una de esas palabras («modelo SIN-10» en la
 * página de SIN-100, «modelo SIN-AB» en la de SIN-A-B), aunque no esté en lo bajado. El principio del código del producto antes de un guion («SIN-30» en la
 * de «SIN-30-G») es el suyo.
 * @param {Record<string, unknown>[]} rows las filas bajadas de la marca, como se bajaron
 * @param {Record<string, any>} [settings] la configuración de la marca
 * @returns {(row: Record<string, unknown>, model?: string) => (text: string) => string}
 */
export function otherModelsOf(rows, settings = {}) {
  const codes = new Map();
  for (const row of rows) for (const code of rowCodes(row)) if (CODE_WORD.test(code) && !codes.has(codeWordKey(code))) codes.set(codeWordKey(code), code);
  const words = listOf(settings.modelWords).map(word => codeWordKey(word)).filter(Boolean);
  return (row, model) => {
    const own = [...rowCodes(row), ...(model === undefined ? [] : [model])].map(codeWordKey);
    const mine = key => own.some(code => code === key || code.startsWith(`${key}-`));
    return text => {
      const found = [...String(text ?? '').matchAll(WORD)].map(([word]) => word);
      for (const [i, word] of found.entries()) {
        for (const piece of word.includes('/') ? [word, ...word.split('/')] : [word]) {
          const key = codeWordKey(piece);
          if (mine(key)) continue;
          if (codes.has(key)) return codes.get(key);
          if (i > 0 && words.includes(codeWordKey(found[i - 1])) && (CODE_WORD.test(piece) || CAPITALS_CODE.test(piece))) return piece;
        }
      }
      return '';
    };
  };
}

/**
 * Lo que la transformación de una ficha necesita para leer sus textos y contar lo que deja fuera.
 * @param {{ report: any, leaks: { urls: string[], notes: string[] }, title: string, url: string, code?: string, dropValues?: Set<string>, brokenTexts?: Set<string>, englishTexts?: Set<string>, english?: boolean, otherModel?: (text: string) => string }} where
 *   `code`: el código del producto, para el informe; `dropValues`: los valores que la configuración deja fuera para este
 *   producto (`valuesToDrop`); `brokenTexts`: las huellas de las líneas que dice rotas en su página (`brokenTextsFor`);
 *   `englishTexts`: las huellas de los textos que dice en inglés (`englishTextsFor`): el informe anota cuáles dejaron
 *   fuera algo (`report.englishTextsUsed`);
 *   `english`: la página está en inglés y la configuración dice `englishPages` (`englishPage`): todo texto se deja fuera,
 *   menos las normas; `otherModel`: el código de otro producto de la marca que lleva un texto, o '' (`otherModelsOf`)
 */
export function textContext({ report, leaks, title, url, code, dropValues = new Set(), brokenTexts = new Set(), englishTexts = new Set(), english = false, otherModel = () => '' }) {
  const drop = (field, rule, example) => {
    dropText(report, field, rule, example);
    if (rule === COMPOSITION_RULE && compositionClaim(example)) noteComposition(report, { code, title, url, field, text: String(example) });
  };
  return {
    report, leaks, title, url, drop, dropValues, brokenTexts, otherModel,
    /** ¿Es una línea (limpia) de la página una de las que la configuración dice rotas? */
    brokenLine: line => brokenTexts.size > 0 && brokenTexts.has(textChecksum(line)),
    /** Lee un texto: reparado (y anotado en el informe) y limpio; '' si lleva caracteres rotos que no se reparan. */
    read(field, value) {
      const result = readText(value);
      if (result.broken) { drop(field, 'caracteres rotos que no se pueden reparar', result.before); return ''; }
      if (result.repaired) noteRepair(report, { field, title, url, before: result.before, after: result.text });
      return result.text;
    },
    /** La primera regla que detiene el texto, o '' si pasa. No cuenta nada; anota la huella de `englishTexts` que lo detiene. */
    problem(text, kind = 'text') {
      if (brokenTexts.size && brokenTexts.has(textChecksum(text))) return BROKEN_TEXT_RULE;
      if (englishTexts.size && englishTexts.has(textChecksum(text))) {
        const used = (report.englishTextsUsed ??= []);
        if (!used.includes(textChecksum(text))) used.push(textChecksum(text));
        return ENGLISH_TEXT_RULE;
      }
      if (hasPageCode(text)) return 'código de la página';
      const [first] = textProblems(text, kind, leaks);
      if (first) return first.rule;
      if (english && kind === 'text') return ENGLISH_PAGE_RULE;
      return isEnglish(text) ? 'en inglés' : '';
    },
    /** ¿Pasa el texto? Si no, se cuenta una vez, bajo la primera regla que lo detiene. */
    passes(field, text, kind = 'text') {
      const rule = this.problem(text, kind);
      if (rule) drop(field, rule, text);
      return !rule;
    },
  };
}

/** La regla con que se cuenta un valor que la configuración deja fuera (`dropValues`). */
export const DROP_VALUE_RULE = 'valor que la configuración deja fuera (dropValues)';

/**
 * Los valores publicados que la configuración deja fuera para un producto (`dropValues`): los de las entradas sin
 * `products` y los de las que nombran su código o su página. Un valor así no es del producto (una hoja de cálculo
 * convirtió una talla en un número de fecha): la fila de la tabla o la variante que lo lleva se deja fuera entera.
 * @returns {Set<string>}
 */
export function valuesToDrop(settings, model, url) {
  const out = new Set();
  for (const entry of listOf(settings.dropValues)) {
    const products = listOf(entry?.products);
    const mine = !products.length || products.some(product => (String(product).startsWith('https://') ? pageAddress(product) === pageAddress(url) : model !== undefined && modelKey(product) === modelKey(model)));
    if (mine && typeof entry?.value === 'string') out.add(entry.value);
  }
  return out;
}

/** Anota una reparación de caracteres rotos, una vez por texto. */
export function noteRepair(report, repair) {
  if (!report.repairs.some(item => item.url === repair.url && item.before === repair.before)) report.repairs.push(repair);
}

// Una frase termina en «.», «!» o «?», con las comillas o los paréntesis que la cierran.
const TERMINATED = /[.!?]["'”’»)\]]*$/;
// Un final de frase posible dentro de una línea: el signo, lo que la cierra, espacio y el principio de otra.
const SENTENCE_END = /[.!?]+["'”’»)\]]*\s+(?=[\p{Lu}\p{N}¿¡"“«(])/gu;

/**
 * Las frases de una línea, partidas donde termina una frase y empieza otra: solo donde la prueba de origen ve el final
 * de una frase (`sentenceEndsAt`: no después de una abreviatura de la lista, de unos puntos suspensivos ni de una
 * pregunta seguida de su respuesta negativa).
 */
function splitSentences(line) {
  const out = [];
  let start = 0;
  for (const match of line.matchAll(SENTENCE_END)) {
    const at = /** @type {number} */ (match.index);
    const mark = match[0].trimEnd();
    if (!sentenceEndsAt(line, at + mark.length)) continue;
    out.push(line.slice(start, at + mark.length));
    start = at + match[0].length;
  }
  if (start < line.length) out.push(line.slice(start));
  return out.map(sentence => sentence.trim()).filter(Boolean);
}

/**
 * Las frases de un texto del fabricante, en su orden. Las líneas van en grupos (`lineGroups`): una línea sigue en la
 * siguiente solo donde la página partió una frase (`continuesLine`); si no, la línea es un pedazo aparte, terminado o no.
 * Una línea vacía, o solo una viñeta, corta. La última frase de un grupo lleva `stop` cuando el texto no sigue en el
 * grupo siguiente (`groupsFlow`: lo separa una línea vacía, o donde termina el grupo no termina una frase del texto
 * unido): la descripción no cruza ahí. Un grupo con una línea que la configuración dice rota (`isBroken`) es un pedazo
 * con `broken`: no se usa, ni partido en frases.
 * @param {string} text el texto ya reparado
 * @param {(line: string) => boolean} [isBroken]
 * @param {{ lowercaseJoins?: boolean }} [options] para `continuesLine` (el ajuste de la marca)
 * @returns {{ text: string, terminated: boolean, stop: boolean, broken: boolean }[]}
 */
export function sentencesOf(text, isBroken = () => false, options = {}) {
  const groups = lineGroups(textLines(text), isBroken, undefined, options);
  const out = [];
  groups.forEach((group, g) => {
    if (group.broken) { out.push({ text: group.text, terminated: false, stop: true, broken: true }); return; }
    const sentences = splitSentences(group.text);
    const flows = groupsFlow(group, groups[g + 1]);
    sentences.forEach((sentence, i) => out.push({ text: sentence, terminated: TERMINATED.test(sentence), stop: i === sentences.length - 1 && !flows, broken: false }));
  });
  return out;
}

/**
 * Las frases de la prosa de una página bajada: las de su resumen y las de cada párrafo de su descripción, partidas como
 * las lee la descripción (`sentencesOf`). Una entrada de `brokenTexts` puede llevar la huella de una sola frase: la
 * descripción se detiene antes de ella y conserva las anteriores, y la transformación la busca aquí para saber si sigue
 * en la página.
 * @param {Record<string, unknown>} row la fila tal como se bajó
 * @param {Record<string, any>} [settings] la configuración de la marca
 * @returns {string[]}
 */
export function pageSentences(row, settings) {
  const paragraphs = [row?.summary, ...listOf(row?.description)].map(textOf).filter(Boolean);
  return paragraphs.flatMap(text => sentencesOf(repairText(text).text, undefined, joinOptions(settings)).map(sentence => sentence.text));
}

/**
 * La descripción: las frases del principio del texto del fabricante (`summary` y si no hay, el primer párrafo de
 * `description`; o el que diga `descriptionFrom`), enteras y en orden, hasta `MAX_DESCRIPTION_LENGTH` caracteres. Se
 * detiene antes de la primera frase que no pasa o no cabe: nunca una frase cortada, nunca una frase posterior pegada
 * después de una que se dejó fuera. Un texto que la tienda cortó («…» al final) o de menos de tres palabras no es una
 * descripción.
 * @returns {string | undefined}
 */
export function descriptionOf(row, settings, context) {
  const FIELD = 'descripción';
  const summary = textOf(row.summary);
  const first = textOf(listOf(row.description)[0]);
  const from = settings.descriptionFrom;
  const raw = from === 'summary' ? summary : from === 'description' ? first : (cleanLines(summary) ? summary : first);
  if (!cleanLines(raw)) return undefined;
  const repair = repairText(raw);
  if (repair.broken) { context.drop(FIELD, 'caracteres rotos que no se pueden reparar', cleanQuery(raw)); return undefined; }
  const whole = cleanLines(repair.text);
  if (repair.repaired) noteRepair(context.report, { field: FIELD, title: context.title, url: context.url, before: cleanQuery(raw), after: whole });
  if (/(?:…|\.\.\.)$/.test(whole)) { context.drop(FIELD, 'texto cortado por la tienda («…» al final)', whole); return undefined; }
  if (wordCount(whole) < 3) { context.drop(FIELD, 'menos de tres palabras', whole); return undefined; }
  const taken = [];
  const sentences = sentencesOf(repair.text, line => context.brokenLine?.(line) ?? false, joinOptions(settings));
  /** La primera frase que la descripción no lee: las líneas rotas desde ahí se cuentan igual. */
  let rest = sentences.length;
  for (const [i, sentence] of sentences.entries()) {
    rest = i + 1;
    if (sentence.broken) { context.drop(FIELD, BROKEN_TEXT_RULE, sentence.text); break; }
    if (!sentence.terminated) { context.drop(FIELD, 'frase sin terminar', sentence.text); break; }
    if (!context.passes(FIELD, sentence.text)) break;
    const next = [...taken, sentence.text].join(' ');
    if (readLength(next) > MAX_DESCRIPTION_LENGTH) {
      if (!taken.length) context.drop(FIELD, `frase de más de ${formatCount(MAX_DESCRIPTION_LENGTH)} caracteres`, sentence.text);
      break;
    }
    taken.push(sentence.text);
    // El texto no sigue en el grupo siguiente (una línea vacía, o una línea que no empieza otra frase): ahí se detiene.
    if (sentence.stop) break;
  }
  // Una línea que la configuración dice rota se cuenta aunque la descripción se haya detenido antes de llegar a ella.
  for (const sentence of sentences.slice(rest)) if (sentence.broken) context.drop(FIELD, BROKEN_TEXT_RULE, sentence.text);
  if (!taken.length) return undefined;
  // Una descripción que nombra otro producto de la marca es la de ese otro: se deja fuera entera.
  const description = taken.join(' ');
  if (context.otherModel(description)) { context.drop(FIELD, OTHER_MODEL_RULE, description); return undefined; }
  return description;
}

/**
 * Los pedazos de la descripción, para no repetirlos en las características: partida en cada signo de frase seguido de un
 * espacio y de una mayúscula o una cifra, también después de una abreviatura («100% pvc. Sin partes metálicas.» da los
 * dos). Aquí no se corta nada que se escriba: solo se compara.
 */
const sentenceKeys = description => new Set(description
  ? [description, ...description.split(/(?<=[.!?]["'”’»)\]]*)\s+(?=[\p{Lu}\p{N}¿¡"“«(])/u)].map(normalizeText)
  : []);

/**
 * Las características: las líneas de `features` que pasan, en orden, de `MAX_CHARACTERISTIC_LENGTH` caracteres como
 * máximo, sin repetir una frase de la descripción ni otra línea; las primeras `MAX_IMPORTED_CHARACTERISTICS`. Las líneas
 * de una frase que la página partió (`lineGroups`) son una sola característica, unidas con un espacio, y se cuentan como
 * una línea leída.
 * @returns {string[] | undefined}
 */
export function characteristicsOf(row, settings, description, context) {
  const FIELD = 'característica';
  if (settings.features === false) {
    // No se leen, pero se cuentan: el informe dice cuántas líneas bajadas no se leyeron y por qué.
    tallyUnread(context.report, FIELD, 'la configuración dice features: false', listOf(row.features).filter(value => readText(value).text || readText(value).broken).length);
    return undefined;
  }
  const seen = sentenceKeys(description);
  const out = [];
  // Cada línea leída: reparada y limpia; '' la vacía y la que lleva caracteres rotos que no se reparan (esa se cuenta
  // como dejada fuera y corta la frase, como en la prueba de origen).
  let broken = 0;
  const lines = listOf(row.features).map(value => {
    if (!readText(value).text && !readText(value).broken) return '';
    const text = context.read(FIELD, value);
    if (!text) broken += 1;
    return text;
  });
  // Las líneas de una frase que la página partió van juntas: una línea así no es una característica sola. Con
  // `bulletItems`, en una lista con viñetas, una línea sin viñeta sigue el elemento de la anterior.
  const joins = settings.bulletItems === true ? bulletJoins(listOf(row.features)) : undefined;
  const groups = lineGroups(lines, line => context.brokenLine?.(line) ?? false, joins, joinOptions(settings));
  for (const { text, broken: isBroken } of groups) {
    // Una línea que la configuración dice rota no se publica, ni unida a la línea que la sigue.
    if (isBroken) { context.drop(FIELD, BROKEN_TEXT_RULE, text); continue; }
    if (!context.passes(FIELD, text)) continue;
    if (context.otherModel(text)) { context.drop(FIELD, OTHER_MODEL_RULE, text); continue; }
    if (readLength(text) > MAX_CHARACTERISTIC_LENGTH) { context.drop(FIELD, `más de ${formatCount(MAX_CHARACTERISTIC_LENGTH)} caracteres`, text); continue; }
    const key = normalizeText(text);
    if (seen.has(key)) { context.drop(FIELD, 'repite una frase de la descripción o una línea anterior', text); continue; }
    seen.add(key);
    out.push(text);
  }
  const read = groups.length + broken;
  for (const text of out.slice(MAX_IMPORTED_CHARACTERISTICS)) context.drop(FIELD, `más de ${formatCount(MAX_IMPORTED_CHARACTERISTICS)} en la ficha`, text);
  const written = out.slice(0, MAX_IMPORTED_CHARACTERISTICS);
  tallyText(context.report, FIELD, { read, written: written.length });
  return written.length ? written : undefined;
}

/**
 * ¿Es la fila `name` una de las que dicen las variantes (`variantSpecs`) y las variantes escritas llevan su atributo? Una
 * entrada es el nombre de la fila, que es también el del atributo, o `{ name, attribute }` cuando la tabla la nombra de otra
 * forma («Tallas», y las variantes llevan «Talla»).
 * @param {Set<string>} variantAttributes los atributos que llevan las variantes escritas (con `normalizeText`)
 */
function carriedByVariants(settings, name, variantAttributes) {
  return listOf(settings.variantSpecs).some(entry => (typeof entry === 'string'
    ? entry === name && variantAttributes.has(normalizeText(name))
    : entry?.name === name && typeof entry.attribute === 'string' && variantAttributes.has(normalizeText(entry.attribute))));
}

/**
 * Las especificaciones: las filas de `specs` que pasan (nombre y valor), en orden, dentro de los límites del contrato y
 * sin repetir un nombre. Las filas que la configuración nombra: las de normas (`normSpecs`) van a las normas, partidas
 * en sus comas; las de `dropSpecs` nunca se muestran; las de `variantSpecs`, solo cuando las variantes escritas del
 * producto llevan ese atributo (`variantAttributes`; el de la entrada, si la fila se llama de otra forma); con
 * `specNames`, solo esos nombres; un valor que empieza como dice `dropSpecValuesStartingWith` es el texto de un control
 * del formulario.
 * @param {Set<string>} variantAttributes los atributos que llevan las variantes escritas (con `normalizeText`)
 * @returns {{ specifications?: { name: string, value: string }[], norms: string[] }}
 */
export function specificationsOf(row, settings, variantAttributes, context) {
  const FIELD = 'especificación';
  const out = [];
  const norms = [];
  const names = new Set();
  let read = 0;
  for (const spec of listOf(row.specs)) {
    if (!spec || typeof spec !== 'object') continue;
    read += 1;
    // El nombre y el valor se leen juntos: una fila con caracteres rotos que no se reparan se cuenta una vez.
    const [rawName, rawValue] = [readText(spec.name), readText(spec.value)];
    if (rawName.broken || rawValue.broken) { context.drop(FIELD, 'caracteres rotos que no se pueden reparar', `${rawName.before}: ${rawValue.before}`); continue; }
    const name = context.read(FIELD, spec.name);
    const value = context.read(FIELD, spec.value);
    const shown = `${name}: ${value}`;
    if (!name || !value) { context.drop(FIELD, 'fila sin nombre o sin valor', shown); continue; }
    if (context.dropValues?.has(value)) { context.drop(FIELD, DROP_VALUE_RULE, shown); continue; }
    if (listOf(settings.normSpecs).includes(name)) {
      norms.push(...value.split(',').map(part => part.trim()).filter(Boolean));
      context.drop(FIELD, 'va a las normas (fila de normas de la configuración)', shown);
      continue;
    }
    if (listOf(settings.dropSpecs).includes(name)) { context.drop(FIELD, 'fila que la configuración no muestra', shown); continue; }
    if (carriedByVariants(settings, name, variantAttributes)) { context.drop(FIELD, 'la dicen las variantes', shown); continue; }
    if (settings.specNames && !listOf(settings.specNames).includes(name)) { context.drop(FIELD, 'nombre de fila fuera de la lista de la marca', shown); continue; }
    if (listOf(settings.dropSpecValuesStartingWith).some(start => value.startsWith(start))) { context.drop(FIELD, 'texto de un control del formulario', shown); continue; }
    if (!context.passes(FIELD, name) || !context.passes(FIELD, value)) continue;
    if (readLength(name) > MAX_SPECIFICATION_NAME_LENGTH) { context.drop(FIELD, `nombre de más de ${formatCount(MAX_SPECIFICATION_NAME_LENGTH)} caracteres`, shown); continue; }
    if (readLength(value) > MAX_SPECIFICATION_VALUE_LENGTH) { context.drop(FIELD, `valor de más de ${formatCount(MAX_SPECIFICATION_VALUE_LENGTH)} caracteres`, shown); continue; }
    const key = normalizeText(name);
    if (names.has(key)) { context.drop(FIELD, 'nombre de fila repetido', shown); continue; }
    names.add(key);
    out.push({ name, value });
  }
  for (const spec of out.slice(MAX_SPECIFICATIONS)) context.drop(FIELD, `más de ${formatCount(MAX_SPECIFICATIONS)} en la ficha`, `${spec.name}: ${spec.value}`);
  const written = out.slice(0, MAX_SPECIFICATIONS);
  tallyText(context.report, FIELD, { read, written: written.length });
  return { ...(written.length && { specifications: written }), norms };
}

/**
 * Las normas: cada designación de `norms` y de las filas de normas de la tabla que lleva una cifra, cabe en el
 * contrato y pasa las reglas de una norma; sin repetir; las primeras `MAX_STANDARDS`. Nada se saca de un texto corrido.
 * @param {string[]} fromSpecs las designaciones de las filas de normas, ya leídas
 * @returns {{ text: string, sourceUrl: string }[] | undefined}
 */
export function standardsOf(row, fromSpecs, url, context) {
  const FIELD = 'norma';
  const out = [];
  const seen = new Set();
  const fromNorms = listOf(row.norms).filter(value => readText(value).text || readText(value).broken).map(value => context.read(FIELD, value));
  const texts = [...fromNorms, ...fromSpecs];
  for (const text of texts) {
    if (!text) continue;
    if (!/\p{N}/u.test(text)) { context.drop(FIELD, 'no lleva una cifra', text); continue; }
    if (!context.passes(FIELD, text, 'standard')) continue;
    if (readLength(text) > MAX_STANDARD_LENGTH) { context.drop(FIELD, `más de ${formatCount(MAX_STANDARD_LENGTH)} caracteres`, text); continue; }
    const key = normalizeText(text);
    if (seen.has(key)) { context.drop(FIELD, 'norma repetida', text); continue; }
    seen.add(key);
    out.push({ text, sourceUrl: url });
  }
  for (const standard of out.slice(MAX_STANDARDS)) context.drop(FIELD, `más de ${formatCount(MAX_STANDARDS)} en la ficha`, standard.text);
  const written = out.slice(0, MAX_STANDARDS);
  tallyText(context.report, FIELD, { read: texts.length, written: written.length });
  tallyIncluded(context.report, FIELD, ['es una designación de una fila de normas de la tabla (normSpecs)', 'son designaciones de las filas de normas de la tabla (normSpecs)'], fromSpecs.length);
  return written.length ? written : undefined;
}
