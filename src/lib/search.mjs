// @ts-check
// Búsqueda del catálogo sobre la forma pública de producto.
// Apto para el navegador y para node:test: solo importa `pagination.mjs` (la coma de los miles) y `text.mjs`; no lee datos
// ni usa APIs de Node o de Astro.
//
// Uso previsto:
//   - en el navegador, al llegar el índice del catálogo (catalog-index.mjs): `searchText(entrada)` una vez por producto;
//   - en cada búsqueda: `searchMatcher(consulta)` una vez y el resultado sobre el texto de cada producto, y
//     `orderResults` para el orden de los que coinciden (primero los nombrados exactamente, después los que SON lo que se
//     busca, y al final los que solo lo mencionan).
//
// Qué se busca de una consulta (`queryTerms`):
//   - las palabras de relleno («de», «con», «para»: `FILLER_WORDS`) no cuentan, salvo que la consulta sea solo eso;
//   - «sin» sí cuenta, junto con la palabra que sigue: «sin cordón» busca «sin cordón», no «cordón»;
//   - las palabras que valen para casi todo el catálogo («seguridad», «industrial»: `SHARED_WORDS`) ordenan y no filtran;
//   - las demás deben estar todas en el producto, tal como se escribieron, en singular (`singularForms`), en el otro
//     género de un adjetivo común («claros» y «mica clara») o en un sinónimo (`SEARCH_SYNONYMS`): «guantes» encuentra
//     «Guante …» y «gafas» encuentra «Lente …». Cuánto debe coincidir cada una de esas otras formas depende de su largo
//     (`matchesForm`).
/** @import { SearchableProduct } from '../types/site.ts' */
import { formatCount } from './pagination.mjs';
import { cleanQuery, normalizeCode, normalizeText } from './text.mjs';

/** Nombre del parámetro de la URL que lleva la consulta: `/catalogo/?q=...`. */
export const SEARCH_PARAM = 'q';

/**
 * Largo máximo de una búsqueda, en caracteres completos (puntos de código). Lo que pasa de ahí no se busca, no se
 * muestra y no llega a la dirección de la página ni al enlace de la solicitud especial: un texto pegado por error no
 * deja una dirección que ningún servidor acepta. Los campos de búsqueda llevan el mismo límite (`maxlength`).
 */
export const MAX_QUERY_LENGTH = 200;

/**
 * La consulta limpia (`cleanQuery`) recortada a `MAX_QUERY_LENGTH`, sin espacio al final: la que se muestra y la que se
 * busca.
 * @param {unknown} query
 * @returns {string}
 */
function boundedQuery(query) {
  const text = cleanQuery(query);
  if (text.length <= MAX_QUERY_LENGTH) return text;
  return Array.from(text).slice(0, MAX_QUERY_LENGTH).join('').trim();
}

// Una letra o una cifra que se ve: no cuenta una de las que se ignoran por omisión (\p{DI}), que no dibujan nada. Los
// rellenos del hangul (U+115F, U+1160, U+3164, U+FFA0), que lo son, ya los quita `cleanQuery` sin dejar espacio.
const SEARCHABLE = /(?!\p{DI})[\p{L}\p{N}]/u;

/** Palabras de relleno: no se buscan, salvo que la consulta sea solo eso. «sin» no está: cambia lo que se pide. */
export const FILLER_WORDS = Object.freeze(new Set(
  'a al con contra de del e el en la las lo los o para por que u un una unas unos y'.split(' '),
));

/**
 * Palabras que valen para casi todo el catálogo: «zapatos de seguridad» pide calzado, y ninguna bota deja de serlo
 * porque su ficha no diga «seguridad». No filtran (salvo que la consulta sea solo eso): ponen antes, entre los que ya
 * coinciden, los que sí las dicen. En singular.
 */
export const SHARED_WORDS = Object.freeze(new Set('industrial proteccion resistencia resistente seguridad trabajo'.split(' ')));

/**
 * Palabras de la consulta limpia y recortada (la misma que se muestra, `displayQuery`), ya normalizadas: el catálogo
 * filtra sobre exactamente lo que muestra la línea de resultados. Se descartan las palabras sin ninguna letra ni cifra
 * visible.
 * @param {unknown} query
 * @returns {string[]}
 */
export function queryTokens(query) {
  return normalizeText(boundedQuery(query)).split(' ').filter(token => SEARCHABLE.test(normalizeCode(token)));
}

/** Final de la palabra que dice qué es un producto cuyo nombre no lo dice (search-keywords.mjs): «lente!». */
export const PRODUCT_WORD_MARK = '!';
/** Principio de una palabra que la ficha dice que falta (search-keywords.mjs): «libre de polvo» → «sinpolvo». */
export const WITHOUT_PREFIX = 'sin';
/** Entre lo que identifica a un producto y las palabras de su ficha, en su texto de búsqueda. */
const KEYWORDS_START = '\n';

/**
 * Texto de búsqueda de un producto, en dos partes. La primera es lo que lo identifica: nombre, marca, código, códigos de
 * variantes, nombres de categoría y etiquetas de las variantes (sus tallas y colores: «Talla XL», «Amarillo»),
 * normalizados, más las formas sin separadores de los códigos y de las palabras que los llevan. Una etiqueta se lee como
 * la escribe la ficha, igual que el nombre: «Talla mediana» se encuentra con «mediana» y no con «mediano». La segunda,
 * solo si el producto las trae (`keywords`: las del índice, search-keywords.mjs), son las palabras de su ficha, después
 * de un salto de línea y cada una entre espacios: ahí una palabra se busca solo por su principio, y pesa menos.
 * @param {SearchableProduct} product
 * @returns {string}
 */
export function searchText(product) {
  const codes = [product.code, ...product.variants.map(variant => variant.code)];
  const labels = product.variants.map(variant => variant.label);
  const text = normalizeText([product.name, product.brandName, ...codes, ...product.categoryNames, ...labels].join(' '));
  const compact = new Set(codes.map(normalizeCode));
  for (const word of text.split(' ')) compact.add(normalizeCode(word));
  const words = new Set(text.split(' '));
  const own = [text, ...[...compact].filter(form => form && !words.has(form))].join(' ');
  return product.keywords?.length ? `${own}${KEYWORDS_START} ${product.keywords.join(' ')} ` : own;
}

/**
 * Vocabulario de búsqueda: palabras que un cliente en México usa para lo mismo al buscar. No son equivalencias técnicas
 * entre productos. Cada grupo:
 *   - `words`: valen lo mismo; buscar una busca todas («lentes», «gafas», «anteojos»);
 *   - `also`: lo que además se busca con cualquiera de ellas, pero no al revés, y va después: «cubrebocas» busca también
 *     un respirador desechable, y quien escribe «respirador» no pide solo cubrebocas.
 * Una entrada es una palabra o varias que deben estar todas («respirador desechable»); en `words`, varias se reconocen
 * también en la consulta («protector facial»); con «_» van juntas («mascara_para_solda»). Ya normalizadas: sin acentos,
 * en minúsculas y en singular; una raíz vale («solda»). Agregar un grupo o una palabra necesita ver qué devuelve en el
 * catálogo y la revisión de la persona de ventas (docs/catalogo-y-actualizaciones.md, 9).
 * @type {readonly { readonly words: readonly string[], readonly also?: readonly string[] }[]}
 */
export const SEARCH_SYNONYMS = Object.freeze(/** @type {{ words: string[], also?: string[] }[]} */ ([
  // Ojos y cara
  { words: ['lente', 'gafa', 'anteojo'] },
  { words: ['lente oscuro'], also: ['lente gris', 'lente sombra'] },
  { words: ['goggle', 'gogle', 'google'] },
  { words: ['careta', 'protector facial', 'pantalla facial'], also: ['mascara_para_solda'] },
  { words: ['antiempanante', 'antiempano', 'antivaho'] },
  // Soldadura
  { words: ['soldar', 'soldador', 'soldadura'] },
  // Respiración: «cubrebocas» es el desechable
  { words: ['cubreboca', 'tapaboca'], also: ['mascarilla desechable', 'respirador desechable', 'respirador n95'] },
  { words: ['mascarilla'], also: ['respirador desechable', 'respirador n95'] },
  { words: ['respirador'], also: ['mascarilla', 'mascara respiratoria'] },
  // Oídos
  { words: ['auditivo', 'auditiva', 'oido', 'protector auditivo'], also: ['orejera', 'tapon'] },
  { words: ['concha'], also: ['orejera'] },
  // Manos
  { words: ['guante', 'gte'] },
  { words: ['anticorte', 'corte'] },
  { words: ['antiimpacto', 'antimpacto', 'impacto'] },
  { words: ['cuero', 'piel'], also: ['carnaza'] },
  // Calzado
  { words: ['bota', 'calzado', 'zapato', 'botin', 'borcegui'] },
  { words: ['bota hule'], also: ['bota pvc', 'bota jardinera'] },
  { words: ['casquillo', 'puntera'] },
  // Ropa y cuerpo
  { words: ['overol', 'coverol', 'coverall', 'overall'] },
  { words: ['traje'], also: ['overol'] },
  { words: ['chamarra', 'chaqueta'] },
  { words: ['mandil', 'delantal'] },
  { words: ['playera', 'camiseta'] },
  { words: ['faja', 'sacrolumbar'] },
  { words: ['lumbar'], also: ['faja'] },
  { words: ['impermeable', 'lluvia', 'prueba agua'] },
  { words: ['reflejante', 'reflectante', 'reflectivo', 'reflectiva'], also: ['alta visibilidad', 'hv'] },
  { words: ['alta visibilidad', 'hv'], also: ['reflejante'] },
  { words: ['ignifugo', 'ignifuga', 'retardante', 'flama', 'fuego', 'fr'] },
  // Vial
  { words: ['cinta precaucion'], also: ['cinta peligro', 'cinta barricada', 'cinta delimitadora', 'cinta prohibido'] },
  { words: ['cinta peligro'], also: ['cinta precaucion', 'cinta barricada', 'cinta prohibido'] },
  // Cabeza
  { words: ['barbiquejo', 'barboquejo'] },
  // Cómo es
  { words: ['desechable', 'descartable'] },
  { words: ['frio', 'invierno'], also: ['termico', 'termica', 'termoaislante'] },
  { words: ['reutilizable', 'reusable'] },
  { words: ['antiderrapante', 'antideslizante'] },
  { words: ['antiestatico', 'antiestatica', 'esd'] },
]).map(({ words, also = [] }) => Object.freeze({ words: Object.freeze(words), also: Object.freeze(also) })));

/**
 * Raíces de los adjetivos que una ficha escribe en cualquiera de sus dos géneros («casco dieléctrico», «bota
 * dieléctrica»; «lentes claros», «mica clara»): buscar uno busca los dos. Los demás se buscan como se escriben.
 */
const TWO_GENDER_ROOTS = new Set(`aluminizad amarill antiestatic blanc clar dielectric elastic electric electrostatic higienic ligner mecanic medic negr oscur
  petroler plastic quimic reforzad roj termic ventilad`.trim().split(/\s+/));

// Solo una palabra hecha únicamente de letras tiene plural: un código («37-175», «ej1001») se busca tal cual.
const WORD = /^\p{L}+$/u;

/**
 * Formas singulares de una palabra normalizada (sin acentos, en minúsculas): una lista de 0, 1 o 2 palabras. Se usa
 * solo la PRIMERA regla que aplica (terminación y largo); las siguientes no se prueban:
 *   1. termina en «ces» y tiene al menos 5 letras → «ces» cambiado por «z» y la palabra sin su última «s»
 *      («lapices» → «lapiz», «lapice»): un plural en «-ces» viene de «-z» o de «-ce», y la palabra sola no dice cuál;
 *   2. termina en «es» después de «l», «r», «n», «d», «s», «j» o «y», y sin «es» le quedan al menos 3 letras → esa raíz
 *      («overoles» → «overol», «tapones» → «tapon», «redes» → «red»). Si el singular real termina en «e» («cables»),
 *      la raíz («cabl») es parte de él y el producto se encuentra igual;
 *   3. termina en «s» pero no en «is» ni en «us» (en español no cambian en plural: «gris», «tenis», «virus») y le quedan
 *      al menos 3 letras → la palabra sin la «s» («guantes» → «guante», «kits» → «kit»).
 * Una palabra que ninguna regla acepta, o que no está hecha solo de letras (un código), no tiene forma singular.
 * @param {string} token
 * @returns {string[]}
 */
export function singularForms(token) {
  const word = String(token ?? '');
  if (!WORD.test(word)) return [];
  const length = Array.from(word).length;
  if (word.endsWith('ces') && length >= 5) return [`${word.slice(0, -3)}z`, word.slice(0, -1)];
  if (/[lrndsjy]es$/.test(word) && length - 2 >= 3) return [word.slice(0, -2)];
  if (word.endsWith('s') && !/[iu]s$/.test(word) && length - 1 >= 3) return [word.slice(0, -1)];
  return [];
}

/** La forma de una palabra en el otro género, si su raíz está en `TWO_GENDER_ROOTS`. @param {string} word @returns {string[]} */
function otherGender(word) {
  const root = word.slice(0, -1);
  if (!TWO_GENDER_ROOTS.has(root)) return [];
  return word.endsWith('o') ? [`${root}a`] : word.endsWith('a') ? [`${root}o`] : [];
}

/**
 * Con qué se reconoce una palabra en `SEARCH_SYNONYMS`: ella, sus singulares y ella sin su última «s» («goggles» →
 * «goggle»).
 * @param {string} word
 */
const wordKeys = word => [word, ...singularForms(word), ...(word.length > 3 && word.endsWith('s') ? [word.slice(0, -1)] : [])];

/** El primer grupo de sinónimos con una de `keys` entre sus palabras. @param {readonly string[]} keys */
const synonymsOf = keys => SEARCH_SYNONYMS.find(group => keys.some(key => group.words.includes(key)));

/**
 * Formas que se buscan para una palabra normalizada de la consulta, en este orden y sin repetir: la palabra misma, sus
 * formas singulares, su otro género (`TWO_GENDER_ROOTS`) y, si ella o su singular está en un grupo de
 * `SEARCH_SYNONYMS`, las demás palabras del grupo y lo que además se busca (`also`). `tokenAlternatives('lentes')` →
 * `['lentes', 'lente', 'gafa', 'anteojo']`. Una entrada de varias palabras va con sus espacios.
 * @param {string} token
 * @returns {string[]}
 */
export function tokenAlternatives(token) {
  const word = String(token ?? '');
  const own = [word, ...singularForms(word)];
  const group = synonymsOf(wordKeys(word));
  return [...new Set([...own, ...own.flatMap(otherGender), ...(group ? [...group.words, ...(group.also ?? [])] : [])])];
}

/** Una letra o una cifra: lo que forma una palabra. */
const WORD_CHARACTER = /[\p{L}\p{N}]/u;

/**
 * Dónde aparece `needle` en `haystack` a partir de `from` (-1 si no está), sin contar donde el texto dice que falta:
 * «Tapón sin cordón» no tiene cordón, y quien lo busca lo dice («sin cordón», que sí empieza por «sin»).
 * @param {string} haystack
 * @param {string} needle
 * @param {number} [from]
 */
function placeOf(haystack, needle, from = 0) {
  let at = haystack.indexOf(needle, from);
  while (at !== -1 && haystack.startsWith('sin ', at - 4) && (at === 4 || (at > 4 && !WORD_CHARACTER.test(haystack[at - 5])))) at = haystack.indexOf(needle, at + 1);
  return at;
}

/** Lo que va antes de «lente» o «mica» en palabras que las llevan por casualidad: «repelente», «térmica», «química». */
const CHANCE_PREFIX = /(?:repe|exce|ter|qui|econo|cera)$/;

/** ¿`needle` aparece en `haystack`, en cualquier parte (`placeOf`)? @param {string} haystack @param {string} needle */
function contains(haystack, needle) {
  let at = placeOf(haystack, needle);
  if (at === -1 || !/^(?:lente|mica)/.test(needle)) return at !== -1;
  while (at !== -1 && CHANCE_PREFIX.test(haystack.slice(Math.max(0, at - 5), at))) at = placeOf(haystack, needle, at + 1);
  return at !== -1;
}

/**
 * ¿`needle` aparece en `haystack` al principio de una palabra (al inicio o después de algo que no es letra ni cifra)?
 * Con `whole`, además debe terminar ahí la palabra (al final o antes de algo que no es letra ni cifra).
 * @param {string} haystack
 * @param {string} needle
 * @param {boolean} [whole]
 */
function startsWord(haystack, needle, whole = false) {
  for (let at = placeOf(haystack, needle); at !== -1; at = placeOf(haystack, needle, at + 1)) {
    if (at > 0 && WORD_CHARACTER.test(haystack[at - 1])) continue;
    if (!whole || !WORD_CHARACTER.test(haystack[at + needle.length] ?? '')) return true;
  }
  return false;
}

/**
 * ¿Una forma singular o un sinónimo de una palabra de la consulta coincide con el texto? Cuanto más corta es la forma,
 * más exacta debe ser la coincidencia, porque una forma corta aparece por casualidad dentro de otras palabras:
 *   - 5 letras o más: en cualquier parte del texto, igual que una palabra escrita («lentes» → «lente» encuentra
 *     «Sobrelente», «guantes» → «guante» encuentra «Sobreguante»);
 *   - 4 letras: al principio de una palabra («micas» → «mica» encuentra «Mica clara» y no «Protección química»;
 *     «cables» → «cabl» encuentra «Cable»);
 *   - 3 letras: la palabra completa, sola o seguida de «e» («pares» → «par» encuentra «Par …» y no «para» ni
 *     «Separador»; «bases» → «bas» encuentra «Base …» y no «Bastón»; «arnes» → «arn» no encuentra «carnaza»).
 * @param {string} haystack Texto producido por `searchText`.
 * @param {string} form Forma normalizada (`tokenAlternatives`).
 */
function matchesForm(haystack, form) {
  const length = Array.from(form).length;
  if (length >= 5) return contains(haystack, form);
  if (length === 4) return startsWord(haystack, form);
  return startsWord(haystack, form, true) || startsWord(haystack, `${form}e`, true);
}

/**
 * Una de las formas de buscar un término: una palabra como se escribió (`typed`, con su forma de código sin separadores)
 * o las palabras de una forma singular o de un sinónimo, que deben estar todas. `also`: viene de `also` de su grupo.
 * @typedef {{ typed: true, token: string, compact: string } | { typed: false, words: readonly string[], also: boolean }} TermForm
 */
/** Lo que se busca por una palabra (o por varias que se leen juntas) de la consulta. @typedef {readonly TermForm[]} SearchTerm */

/** @param {string} entry Una entrada de `SEARCH_SYNONYMS` o una palabra. @param {boolean} [also] @returns {TermForm} */
const formOf = (entry, also = false) => ({ typed: false, words: entry.split(' ').map(word => word.replaceAll('_', ' ')), also });

/** El término de una palabra de la consulta. @param {string} token @returns {SearchTerm} */
function wordTerm(token) {
  const compact = normalizeCode(token);
  const also = new Set(synonymsOf(wordKeys(compact))?.also ?? []);
  return [{ typed: true, token, compact }, ...tokenAlternatives(compact).slice(1).map(form => formOf(form, also.has(form)))];
}

/** Las entradas de varias palabras que se reconocen en una consulta («protector facial»), cada una con su grupo. */
const PHRASES = SEARCH_SYNONYMS.flatMap(group => group.words.filter(entry => entry.includes(' ')).map(entry => ({ words: entry.split(' '), entry, group })));

/**
 * Lo que se busca de una consulta: los términos que un producto debe tener (`required`) y los que solo ordenan
 * (`shared`: `SHARED_WORDS`). Ver el principio de este archivo.
 * @param {unknown} query
 * @returns {{ required: SearchTerm[], shared: SearchTerm[] }}
 */
function queryTerms(query) {
  const all = [...new Set(queryTokens(query))];
  // Una norma escrita en dos palabras («EN 388», «NOM 113») es una sola; si no, «en» sería relleno.
  for (let at = 0; at + 1 < all.length; at += 1) {
    if (/^(?:en|nom)$/.test(all[at]) && /^\d{3}/.test(all[at + 1])) all.splice(at, 2, `${all[at]}-${all[at + 1]}`);
  }
  const meaningful = all.filter(token => !FILLER_WORDS.has(normalizeCode(token)));
  const tokens = meaningful.length ? meaningful : all;
  const keys = tokens.map(token => wordKeys(normalizeCode(token)));
  /** @type {SearchTerm[]} */
  const required = [];
  /** @type {SearchTerm[]} */
  const shared = [];
  for (let at = 0; at < tokens.length; at += 1) {
    const token = tokens[at];
    if (token === WITHOUT_PREFIX) {
      // «sin cordón»: la palabra y la que sigue, juntas; una ficha también lo escribe «libre de polvo».
      const next = tokens[at + 1];
      required.push(next === undefined ? [formOf(WITHOUT_PREFIX)] : keys[at + 1].flatMap(word => [formOf(`${WITHOUT_PREFIX}_${word}`), formOf(`libre_de_${word}`)]));
      if (next !== undefined) at += 1;
      continue;
    }
    const phrase = PHRASES.find(({ words }) => words.every((word, step) => keys[at + step]?.includes(word)));
    if (phrase) {
      required.push([formOf(phrase.entry), ...phrase.group.words.filter(entry => entry !== phrase.entry).map(entry => formOf(entry)), ...(phrase.group.also ?? []).map(entry => formOf(entry, true))]);
      at += phrase.words.length - 1;
    } else (keys[at].some(word => SHARED_WORDS.has(word)) ? shared : required).push(wordTerm(token));
  }
  return required.length ? { required, shared } : { required: shared, shared: [] };
}

/** Las dos partes de un texto de búsqueda (`searchText`). @param {string} text */
function textParts(text) {
  const at = text.indexOf(KEYWORDS_START);
  return at === -1 ? { own: text, keywords: '' } : { own: text.slice(0, at), keywords: text.slice(at + 1) };
}

/**
 * ¿La palabra empieza una de las palabras de la ficha (con `whole`, es una de ellas)?
 * @param {string} keywords
 * @param {string} word
 * @param {boolean} [whole]
 */
const inKeywords = (keywords, word, whole = false) => keywords !== '' && word !== '' && (whole ? keywords.includes(` ${word} `) || keywords.includes(` ${word}${PRODUCT_WORD_MARK} `) : keywords.includes(` ${word}`));

// Cómo está un término en un producto: solo en las palabras de su ficha, dentro de una palabra de lo que lo identifica, o
// al principio de una.
const IN_KEYWORDS = 1;
const INSIDE_WORD = 2;
const AT_WORD_START = 3;

/**
 * Cómo está una forma en un texto de búsqueda: 0 si no está; si no, `IN_KEYWORDS`, `INSIDE_WORD` o `AT_WORD_START`. Una
 * forma de varias palabras vale lo que la peor de ellas. Una palabra escrita de una o dos letras o cifras («3m») solo se
 * busca al principio de una palabra: dentro de otras («1.83m», «38423mw») aparece por casualidad.
 * @param {{ own: string, keywords: string }} text
 * @param {TermForm} form
 */
function formLevel({ own, keywords }, form) {
  if (form.typed) {
    const { token, compact } = form;
    if (startsWord(own, token) || (compact !== '' && startsWord(own, compact))) return AT_WORD_START;
    if (Array.from(compact).length > 2 && (contains(own, token) || contains(own, compact))) return INSIDE_WORD;
    return inKeywords(keywords, token) || inKeywords(keywords, compact) ? IN_KEYWORDS : 0;
  }
  let level = AT_WORD_START;
  for (const word of form.words) {
    const length = Array.from(word).length;
    if (startsWord(own, word) && (length >= 4 || matchesForm(own, word))) continue;
    if (matchesForm(own, word)) level = Math.min(level, INSIDE_WORD);
    else if (inKeywords(keywords, word.replaceAll(' ', ''), length <= 3)) level = IN_KEYWORDS;
    else return 0;
  }
  return level;
}

/**
 * Prepara una consulta UNA vez y devuelve la función que dice si un texto de búsqueda (resultado de `searchText`) la
 * cumple: el texto debe tener todos los términos de la consulta (`queryTerms`), cada uno en una de sus formas. Una
 * palabra coincide tal como se escribió, en cualquier parte de lo que identifica al producto («guant» encuentra
 * «guante»), o en su forma de código sin separadores («37175» encuentra «37-175»), o en una de sus formas singulares o
 * sus sinónimos (`tokenAlternatives` de la palabra sin signos: «guantes,» y «¿lentes?» se buscan como «guantes» y
 * «lentes»), con la exactitud que pide `matchesForm`; en las palabras de su ficha, al principio de una. Una consulta vacía
 * coincide con todo. Para filtrar muchos productos con la misma consulta, llama a esta función una vez y usa su
 * resultado en cada uno.
 * @param {unknown} query
 * @returns {(text: string | null | undefined) => boolean}
 */
export function searchMatcher(query) {
  const { required } = queryTerms(query);
  return text => {
    const parts = textParts(String(text ?? ''));
    return required.every(term => term.some(form => formLevel(parts, form) > 0));
  };
}

/**
 * ¿El texto de búsqueda de un producto (resultado de `searchText`) contiene todas las palabras de la consulta (cada una
 * tal como se escribió o en una de sus formas, ver `searchMatcher`)? Una consulta vacía coincide con todo.
 * @param {string | null | undefined} text
 * @param {unknown} query
 * @returns {boolean}
 */
export function matchesSearchText(text, query) {
  return searchMatcher(query)(text);
}

/**
 * ¿El producto coincide con la consulta? Cada palabra que cuenta (o una de sus formas: `tokenAlternatives`) debe aparecer
 * en el nombre, la marca, el código, el código o la etiqueta de alguna variante, el nombre de una categoría o, si las
 * trae, las palabras de su ficha. No distingue mayúsculas ni acentos.
 * @param {SearchableProduct} product
 * @param {unknown} query
 * @returns {boolean}
 */
export function matchesQuery(product, query) {
  return matchesSearchText(searchText(product), query);
}

/**
 * Productos que coinciden con la consulta, en el mismo orden. Una consulta vacía los devuelve todos.
 * @template {SearchableProduct} T
 * @param {readonly T[]} products
 * @param {unknown} query
 * @returns {T[]}
 */
export function filterProducts(products, query) {
  if (!isActiveQuery(query)) return [...products];
  const matches = searchMatcher(query);
  return products.filter(product => matches(searchText(product)));
}

/**
 * Lo que `orderResults` lee de un producto además de su texto de búsqueda: su nombre normalizado, sus códigos sin
 * separadores y lo que el nombre dice que ES: su primera palabra (`first`) y las que van antes de la primera de relleno
 * (`subject`: «V-Gard 930 Casco de Seguridad …» → «v-gard 930 casco»). Lo que sigue dice de qué es, con qué o para qué:
 * «Suspensión para casco» no es un casco.
 * @param {SearchableProduct} product
 */
function readIdentity(product) {
  const name = normalizeText(product.name);
  const words = name.split(' ');
  const cut = words.findIndex(word => FILLER_WORDS.has(word) || word === WITHOUT_PREFIX || /^[cp]\//.test(word));
  return { name, codes: [product.code, ...product.variants.map(variant => variant.code)].map(normalizeCode), first: words[0], subject: (cut === -1 ? words : words.slice(0, cut)).join(' ') };
}

/** Cada producto se lee una vez: el navegador ordena los mismos con cada letra que se escribe. @type {WeakMap<object, ReturnType<typeof readIdentity>>} */
const identities = new WeakMap();
/** @param {SearchableProduct} product */
function identityOf(product) {
  let identity = identities.get(product);
  if (!identity) identities.set(product, identity = readIdentity(product));
  return identity;
}

/**
 * ¿El producto es lo que dice el término? 2: su nombre empieza por él. 1: está antes de la primera palabra de relleno de su
 * nombre, o es lo que su ficha dice que es (`PRODUCT_WORD_MARK`). 0: solo lo menciona, o no lo tiene. De una forma de
 * varias palabras cuenta la primera, que dice qué es («respirador desechable»).
 * @param {{ first: string, subject: string }} name
 * @param {string} keywords
 * @param {SearchTerm} term
 */
function isTheProduct(name, keywords, term) {
  let best = 0;
  for (const form of term) {
    const words = form.typed ? [form.token, form.compact] : [form.words[0]];
    const at = (/** @type {string} */ text) => words.some(word => word !== '' && startsWord(text, word) && (form.typed || matchesForm(text, word)));
    if (at(name.first) && formLevel({ own: name.first, keywords: '' }, form.typed ? form : formOf(form.words[0])) > 0) return 2;
    if (at(name.subject) || words.some(word => word !== '' && inKeywords(keywords, `${word}${PRODUCT_WORD_MARK}`))) best = 1;
  }
  return best;
}

/**
 * Orden de los resultados de una búsqueda:
 *   1. los productos que la consulta nombra exactamente: la consulta entera, como se muestra (`displayQuery`), es su
 *      código o el de una de sus variantes comparados con `normalizeCode` («11-730», «11730» o «11 730» nombran el
 *      11-730), o su nombre comparado con `normalizeText` (sin acentos ni mayúsculas);
 *   2. los que SON lo que se busca antes que los que solo lo mencionan (`isTheProduct`), mirando sobre todo la primera
 *      palabra de la consulta, que en español es la cosa: «casco» pone los cascos antes que sus suspensiones y
 *      barbiquejos, y «casco amarillo» también;
 *   3. dónde está la peor de sus palabras (`formLevel`): cada una al principio de una palabra de lo que identifica al
 *      producto, alguna solo dentro de otra palabra («cono» en «Economuff»), o alguna solo en las palabras de su ficha;
 *   4. los que tienen la palabra o un equivalente antes que los que llegan por un sinónimo de una sola dirección (`also`);
 *   5. los que además dicen las palabras que solo ordenan (`SHARED_WORDS`).
 * Con todo igual, el orden en que llegan (el del catálogo). El texto de búsqueda de cada producto lo da `textOf` (por
 * omisión, `searchText`; el navegador pasa el que calculó una vez al llegar el índice). Una consulta que no es una
 * búsqueda (`isActiveQuery`) deja el orden como está. Devuelve una lista nueva. Lo usan el navegador
 * (CatalogSearch.astro) y las pruebas, con este mismo módulo.
 * @template {SearchableProduct} T
 * @param {readonly T[]} products
 * @param {unknown} query
 * @param {(product: T) => string} [textOf]
 * @returns {T[]}
 */
export function orderResults(products, query, textOf = searchText) {
  if (!isActiveQuery(query)) return [...products];
  const shown = displayQuery(query);
  const code = normalizeCode(shown);
  const name = normalizeText(shown);
  const { required, shared } = queryTerms(query);
  const rank = (/** @type {T} */ product) => {
    const identity = identityOf(product);
    if (identity.name === name || (code !== '' && identity.codes.includes(code))) return Infinity;
    const parts = textParts(textOf(product));
    let worst = AT_WORD_START;
    let direct = 1;
    /** Por palabra de la consulta: ¿el producto lo es? La primera dice qué se busca. */
    const is = [];
    let inside = false;
    for (const [at, term] of required.entries()) {
      const levels = term.map(form => formLevel(parts, form));
      const best = Math.max(...levels);
      worst = Math.min(worst, best);
      inside ||= best === INSIDE_WORD;
      if (!term.some((form, index) => levels[index] === best && (form.typed || !form.also))) direct = 0;
      is.push(isTheProduct(identity, parts.keywords, term) * (at === 0 ? 2 : 1));
    }
    // Con una palabra que solo está dentro de otra («cono» en «Ecónomica»), solo cuenta la primera.
    const kind = Math.max(0, ...(inside ? is.slice(0, 1) : is));
    const said = shared.filter(term => term.some(form => formLevel(parts, form) === AT_WORD_START)).length;
    return kind * 1000 + worst * 100 + direct * 10 + Math.min(said, 9);
  };
  return products.map(product => ({ product, rank: rank(product) }))
    .sort((a, b) => (a.rank === b.rank ? 0 : b.rank - a.rank))
    .map(entry => entry.product);
}

/**
 * Consulta tal como se muestra en la página (`cleanQuery`): sin espacios al inicio o al final y con un solo
 * espacio entre palabras. Conserva mayúsculas y acentos (es lo que escribió la persona).
 * Quita sin dejar espacio los caracteres sin ancho: los de dirección (U+202E invertiría las palabras del sitio que
 * siguen al término), los invisibles, el guion suave y los rellenos del hangul (U+115F, U+1160, U+3164, U+FFA0), así
 * «gu<U+200B>ante» y «cas<U+115F>co» se muestran y se buscan «guante» y «casco».
 * Cambia por un espacio el carácter de reemplazo (U+FFFD), que es como llega una secuencia % mal formada de la URL
 * (`?q=%E0%A4%A` → «�%A» → «%A»), los controles y las mitades sueltas de un par sustituto (`encodeURIComponent` no
 * las acepta). Una consulta sin nada visible queda vacía. Hasta `MAX_QUERY_LENGTH` caracteres completos.
 * @param {unknown} query
 * @returns {string}
 */
export function displayQuery(query) {
  return boundedQuery(query);
}

/**
 * ¿La consulta filtra algo? Solo cuando su texto limpio (`displayQuery`) tiene al menos una palabra con letras o números.
 * @param {unknown} query
 * @returns {boolean}
 */
export function isActiveQuery(query) {
  return queryTokens(query).length > 0;
}

/**
 * Línea de resultados del catálogo en tres partes: la frase hasta la comilla de apertura, el término y el
 * cierre. Sin búsqueda, toda la línea va en `lead` y las otras dos partes están vacías. Unidas dan
 * exactamente `resultSummary`. En el navegador el término se escribe aparte, dentro de un <bdi>, para que su
 * dirección (árabe, hebreo) no reordene las palabras del sitio: siempre con nodos de texto, nunca como HTML.
 * Con `options.filtered` (hay filtros marcados) la línea lo dice: «4 productos con filtros» sin búsqueda y
 * «2 resultados para “guante” con filtros» con ella. Desde 1,000 el número lleva la coma de los miles (`formatCount`):
 * «1,996 productos».
 * @param {number} count Productos visibles.
 * @param {unknown} [query]
 * @param {{ filtered?: boolean }} [options]
 * @returns {{ lead: string, term: string, end: string }}
 */
export function resultSummaryParts(count, query = '', options = {}) {
  const total = Math.max(0, Math.trunc(Number(count)) || 0);
  const filters = options?.filtered === true ? ' con filtros' : '';
  const number = formatCount(total);
  if (!isActiveQuery(query)) return { lead: `${number} ${total === 1 ? 'producto' : 'productos'}${filters}`, term: '', end: '' };
  return { lead: `${number} ${total === 1 ? 'resultado' : 'resultados'} para “`, term: displayQuery(query), end: `”${filters}` };
}

/**
 * Línea de resultados del catálogo, en español y con el plural correcto:
 *   sin búsqueda → «10 productos» (singular «1 producto»; «1,996 productos» desde 1,000);
 *   con búsqueda → «3 resultados para “guante”» (singular «1 resultado para “guante”»);
 *   con `options.filtered` → «4 productos con filtros», «2 resultados para “guante” con filtros».
 * Devuelve texto plano: en el navegador se escribe con nodos de texto (`resultSummaryParts`), nunca como HTML.
 * @param {number} count Productos visibles.
 * @param {unknown} [query]
 * @param {{ filtered?: boolean }} [options]
 * @returns {string}
 */
export function resultSummary(count, query = '', options = {}) {
  const { lead, term, end } = resultSummaryParts(count, query, options);
  return `${lead}${term}${end}`;
}

/**
 * El botón que lleva de un grupo de filtros abierto a los resultados (celular y tableta): «Ver 154 resultados», «Ver 1
 * resultado».
 * @param {number} count
 * @returns {string}
 */
export function seeResultsLabel(count) {
  const total = Math.max(0, Math.trunc(Number(count)) || 0);
  return `Ver ${formatCount(total)} ${total === 1 ? 'resultado' : 'resultados'}`;
}
