// El texto de un fabricante tal como lo puede usar el importador: la única limpieza permitida, la reparación exacta de
// los caracteres rotos, el código de la página, el inglés y las reglas de redacción del sitio. Todo es puro: no lee el
// disco ni la red. Lo usan la revisión de lo bajado (auditoria.mjs), la transformación (transformar.mjs) y la prueba de
// origen (origen.mjs), que limpian cada texto con las mismas funciones: así un texto escrito se busca en la página bajada
// limpio de la misma forma.
//
// Lo que se permite hacer con un texto (y nada más): lo que hace `cleanQuery` (src/lib/text.mjs: una línea, sin
// caracteres de control ni invisibles), quitar ™ ® ©, cambiar un espacio de no separación por un espacio, quitar una
// viñeta al principio de una línea y reparar los caracteres rotos cuando cada tramo roto se puede devolver a su forma
// (`repairText`, tramo por tramo). Ningún cambio de mayúsculas, de ortografía, de puntuación, ni una traducción.
import { cleanQuery, normalizeText } from '../../src/lib/text.mjs';
import { invisibleAt } from '../../src/lib/catalog-policy.mjs';
import { emailAddresses, phoneShapedNumbers, registryFindings, textFindings } from '../scan-dist.mjs';

/** Las marcas registradas que se quitan de un texto: ™ ® ©. */
const MARKS = /[™®©]/g;
/** Una viñeta al principio de una línea (con los espacios que la rodean). */
const BULLET = /^[ \t ]*[•●▪◦‣∙][ \t ]*/;
// Lo que no se ve y el validador no deja en una ficha aunque `cleanQuery` lo conserve (U+200C, U+200D, los selectores
// de variante y los demás que Unicode marca para ignorar al dibujar).
const IGNORABLE = /\p{DI}/gu;

/**
 * Un par de caracteres que delata un texto UTF-8 leído como Windows-1252: «Ã©» por «é», «Â°» por «°», «â€œ» por «“».
 * Es la misma señal que usa la revisión de lo bajado para avisar.
 */
export const BROKEN_PAIR = /Ã[\u0080-¿ŒœŠšŸŽžƒˆ˜–—‘-„†-•…‰‹›€™]|Â[ -¿]|â€/;

// Windows-1252: los caracteres de los bytes 0x80 a 0x9F que no son los de Latin-1. Los demás bytes de 0x80 a 0xFF son
// el carácter del mismo número (también los de 0x80 a 0x9F, cuando el texto se leyó como Latin-1).
const CP1252_HIGH = '€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ';
const CP1252_BYTES = new Map([...CP1252_HIGH].map((character, index) => [character, 0x80 + index]).filter(([character]) => character !== '\u0000'));
const UTF8 = new TextDecoder('utf-8', { fatal: true });
/** El byte de Windows-1252 (o de Latin-1) de un carácter. */
const byteOf = character => {
  const point = character.codePointAt(0) ?? 0;
  return point >= 0x80 && point <= 0xFF ? point : /** @type {number} */ (CP1252_BYTES.get(character));
};
/** Un byte de continuación de UTF-8 (0x80 a 0xBF), escrito como su carácter de Windows-1252 o de Latin-1. */
const CONTINUATION = `[\\u0080-\\u00BF${[...CP1252_BYTES.keys()].join('')}]`;
/**
 * Un tramo roto: una o más letras de UTF-8 leídas como Windows-1252, seguidas, con las tres primeras que delata
 * `BROKEN_PAIR`: «Ã» o «Â» y un byte de continuación («Ã©», «Â°»), o «â» y dos («â€œ»).
 */
const BROKEN_RUN = new RegExp(`(?:[ÂÃ]${CONTINUATION}|â${CONTINUATION}{2})+`, 'g');

/**
 * Repara un texto que la tienda sirvió con su UTF-8 leído como Windows-1252 («japonÃ©s» → «japonés»), tramo por tramo:
 * cada tramo roto (`BROKEN_RUN`), escrito como bytes de Windows-1252 y leído como UTF-8, vuelve a su forma si da un
 * texto válido sin el carácter de reemplazo; lo demás del texto no se toca («Lente – ArmazÃ³n» → «Lente – Armazón»).
 * Es exacto y reversible: no adivina ninguna letra. Si después queda un par roto (un tramo que no vuelve a su forma) o
 * el texto lleva el carácter de reemplazo, el texto no se puede reparar.
 * @param {string} text
 * @returns {{ text: string, repaired: boolean, broken: boolean }} `repaired`: se usó la reparación; `broken`: lleva
 *   un par roto que no se puede devolver (ese texto no se usa)
 */
export function repairText(text) {
  // El carácter de reemplazo ya perdió la letra que había ahí: no hay nada que devolver.
  if (text.includes('�')) return { text, repaired: false, broken: true };
  if (!BROKEN_PAIR.test(text)) return { text, repaired: false, broken: false };
  const fixed = text.replace(BROKEN_RUN, run => {
    try {
      const decoded = UTF8.decode(Uint8Array.from([...run].map(byteOf)));
      return decoded.includes('�') ? run : decoded;
    } catch {
      return run;
    }
  });
  if (BROKEN_PAIR.test(fixed)) return { text, repaired: false, broken: true };
  return { text: fixed, repaired: true, broken: false };
}

/**
 * Un texto del fabricante limpio, sin reparar: cada línea sin su viñeta, sin ™ ® ©, el espacio de no separación como
 * espacio, sin los caracteres que no se ven, y después `cleanQuery` (una línea, un solo espacio entre palabras).
 * @param {unknown} value
 * @returns {string}
 */
export function cleanLines(value) {
  if (typeof value !== 'string') return '';
  const lines = value.split(/\r\n|\r|\n/).map(line => line.replace(BULLET, ''));
  return cleanQuery(lines.join('\n').replace(MARKS, '').replace(/ /g, ' ').replace(IGNORABLE, ''));
}

/**
 * Un texto del fabricante listo para usar: reparado si hace falta (`repairText`) y limpio (`cleanLines`). Si lleva
 * caracteres rotos que no se pueden reparar, `text` es '' y `broken` es true: ese texto no se usa.
 * @param {unknown} value
 * @returns {{ text: string, repaired: boolean, broken: boolean, before: string }} `before`: el texto como llegó, en una
 *   línea, para el informe
 */
export function readText(value) {
  const raw = typeof value === 'string' ? value : '';
  const repair = repairText(raw);
  if (repair.broken) return { text: '', repaired: false, broken: true, before: cleanQuery(raw) };
  return { text: cleanLines(repair.text), repaired: repair.repaired, broken: false, before: cleanQuery(raw) };
}

/**
 * Las líneas de un texto, cada una reparada y limpia como `readText`, sin las vacías. Si un tramo roto del texto no se
 * puede reparar, no se usa ninguna línea, como en `readText`.
 * @param {unknown} value
 * @returns {string[]}
 */
export function readLines(value) {
  const raw = typeof value === 'string' ? value : '';
  const repair = repairText(raw);
  if (repair.broken) return [];
  return repair.text.split(/\r\n|\r|\n/).map(cleanLines).filter(Boolean);
}

/**
 * Código de la página que sobrevivió a la descarga: una etiqueta o una entidad de HTML, el código corto de un
 * constructor de páginas (un corchete seguido de un nombre en minúsculas con un guion bajo: «[vc_row …]»,
 * «[/vc_column_text]»), o un «<» o un «>» suelto al principio o al final del texto, que es lo que queda de una etiqueta
 * cortada («…del tiempo>», «<a»). Un corchete en la escritura de siempre («[opcionalmente en silicona]») es texto, y
 * también una comparación con su cifra al principio («>40 kN», «< 1 %», «< +15 %»). El texto entero se deja fuera: no
 * se le quita el signo.
 */
const PAGE_CODE = /<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?\/?>|<!--|&(?:[a-z][a-z0-9]{1,30}|#\d{1,7}|#x[0-9a-f]{1,6});|\[\/?[a-z][a-z0-9]*_[a-z0-9_]*(?=[\s\]=])/i;
const LONE_ANGLE = /^\s*[<>](?!\s*[+\-±]?\s*\d)|[<>]\s*$/u;
/** ¿El texto lleva código de la página? */
export const hasPageCode = text => PAGE_CODE.test(String(text ?? '')) || LONE_ANGLE.test(String(text ?? ''));

// El inglés, con la prueba de la revisión de lo bajado: un texto de ocho palabras o más con más palabras comunes del
// inglés que del español, y al menos tres.
const SPANISH_WORDS = new Set('el la los las de del en con para por que una un es se su sus al y o como más no sin sobre entre cuando este esta'.split(' '));
const ENGLISH_WORDS = new Set('the of and for with to in is are this that your our from by on as it be can or you will which an at'.split(' '));
/** ¿El texto está en inglés? Un texto de menos de ocho palabras no se puede decir. */
export function isEnglish(text) {
  const words = String(text ?? '').toLowerCase().match(/[a-záéíóúñ]+/g) ?? [];
  if (words.length < 8) return false;
  const spanish = words.filter(word => SPANISH_WORDS.has(word)).length;
  const english = words.filter(word => ENGLISH_WORDS.has(word)).length;
  return english > spanish && english >= 3;
}

/** Títulos que son de relleno, no el nombre de un producto. */
export const PLACEHOLDER_TITLES = Object.freeze(['NUEVO', 'NEW', 'TEST', 'PRUEBA', 'PRODUCTO']);
/** ¿Es un texto de relleno («#N/A», «Lorem ipsum»)? */
export const isPlaceholderText = text => /^\s*(?:#?N\/A|#VALUE!|#REF!|null|undefined)\s*$/i.test(String(text ?? '')) || /lorem ipsum/i.test(String(text ?? ''));

/** Cuántas palabras tiene un texto (tramos de letras o cifras). */
export const wordCount = text => (String(text ?? '').match(/[\p{L}\p{N}]+/gu) ?? []).length;

// Dónde termina y dónde empieza una frase dentro de un texto del fabricante. Lo usan las dos partes del importador que
// cortan un texto en frases: la descripción (contenido.mjs) y la prueba de origen (origen.mjs). Así el importador nunca
// escribe un corte que la prueba no acepta, y la prueba no acepta un corte que cambia lo que dice el texto.
/** El signo con que termina una frase («.», «!» o «?», uno o más) y lo que la cierra. */
const SENTENCE_MARK = /([.!?]+)["'”’»)\]]*$/u;
/**
 * Una abreviatura: una palabra de una a tres letras justo antes del punto («p.», «No.», «Ej.», «cm.»). No se distingue
 * de una palabra corta («uso.», «uno.»): tampoco ahí termina una frase, que es lo que no cambia lo que dice el texto.
 */
const ABBREVIATION = /(?:^|[^\p{L}\p{N}])\p{L}{1,3}$/u;

/**
 * ¿Termina una frase de `text` en `end`? Lo de antes termina con «.», «!» o «?» (y lo que la cierra) y lo sigue un
 * espacio, o es el final del texto. No termina una frase: el punto de «3.5» (no lo sigue un espacio), el de una
 * abreviatura de hasta tres letras («p.», «No.», «Ej.»), unos puntos suspensivos («...»; «…» no es el signo de una
 * frase) ni una pregunta que sigue en el mismo texto («¿Apto…? No.»): un texto termina en «?» solo donde termina.
 * @param {string} text
 * @param {number} end
 */
export function sentenceEndsAt(text, end) {
  const match = SENTENCE_MARK.exec(text.slice(0, end));
  if (!match) return false;
  const last = end === text.length;
  if (!last && !/\s/u.test(text[end])) return false;
  const mark = match[1];
  if (mark.includes('?')) return last;
  if (mark.includes('..')) return false;
  if (mark === '.' && ABBREVIATION.test(text.slice(0, match.index))) return false;
  return true;
}

/** ¿Empieza una frase de `text` en `start`? Es el principio del texto, o lo de antes es el final de una frase y un espacio. */
export function sentenceStartsAt(text, start) {
  if (start === 0) return true;
  const before = text.slice(0, start);
  return sentenceEndsAt(text, before.replace(/\s+$/u, '').length);
}

/** Las palabras que niegan («no», «ni», «sin», «nunca», «excepto», «salvo»), sin acentos y sin distinguir mayúsculas. */
const NEGATION = /(?:^|[^a-z0-9])(?:no|ni|sin|nunca|excepto|salvo)(?![a-z0-9])/;
const fold = text => String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
/** ¿Lleva el texto una negación («No recomendado para», «Sin», «NUNCA»)? */
export const negates = text => NEGATION.test(fold(text));

/** El final de una línea que termina una frase o un rótulo: «.», «!», «?», «…» o «:», con lo que los cierra. */
const LINE_END = /[.!?…:]["'”’»)\]]*$/u;
/** El final de una línea que deja la frase abierta: una coma, un punto y coma, un guion o una palabra que pide otra. */
const OPEN_END = /(?:[,;–-]|(?:^|[^\p{L}\p{N}])(?:a|al|con|de|del|e|el|en|entre|la|las|lo|los|o|para|por|que|sin|sobre|u|un|una|y))$/u;

/**
 * ¿La línea `next` sigue la frase que la página partió al final de `previous`? `previous` no termina una frase ni un
 * rótulo, y `next` empieza con minúscula, o `previous` termina abierta (en una coma o en una palabra como «de» o «y»):
 * «Guante de nitrilo que no es» / «apto para soldar», «Soporta una carga de» / «3.5 toneladas».
 */
export const continuesLine = (previous, next) => Boolean(previous) && Boolean(next) && !LINE_END.test(previous) && (/^\p{Ll}/u.test(next) || OPEN_END.test(previous));

/**
 * Las líneas o los párrafos de un texto (el resumen, la descripción, las características), juntados donde la página
 * partió una frase (`continuesLine`): cada grupo es una pieza, sus líneas unidas con un espacio. Una línea vacía corta
 * (no hay frase que siga del otro lado).
 * @param {string[]} lines las líneas ya limpias, '' la vacía o la que no se puede usar
 * @returns {{ text: string, lines: number }[]}
 */
export function lineGroups(lines) {
  const groups = [];
  lines.forEach((line, i) => {
    if (!line) return;
    if (groups.length && continuesLine(lines[i - 1], line)) {
      const group = groups[groups.length - 1];
      group.text = `${group.text} ${line}`;
      group.lines += 1;
    } else groups.push({ text: line, lines: 1 });
  });
  return groups;
}

// La voz del vendedor y las frases de venta: una regla del importador, no del escáner del sitio. El texto de una tienda
// habla por ella («nuestros cinturones», «el más vendido», «visita nuestra tienda en línea») y en el sitio parecería que
// habla Sercom Active. La lista sale de lo que publican las ocho marcas: la primera persona del plural (los posesivos y
// los verbos que usan), y las frases de venta: «más vendido», «favorito», «muy popular», «muy buscado», «tienda en
// línea», «haz tu compra», «compra ahora», «envíos», «no te pierdas», «no busque más», «el mejor», «lo mejor», «precio
// accesible», «calidad de primera» y los llamados a contactar a la tienda; las afirmaciones que no se pueden probar
// («el más rendidor», «rendidor» como frase entera o con «muy» o «más», «único en el mercado», «el único… del mercado»,
// «los más… del mercado», «número uno», «número 1 en ventas», «el preferido de», «líder en», «inigualable», «insuperable»,
// «incomparable», «revolucionario», «excelente calidad», «calidad premium», «la más alta calidad», «máxima calidad»,
// «primera calidad», «calidad superior», «alta calidad», «producto estrella», «top en ventas», «mejor precio», «pídelo
// ya», «el producto más completo»); cualquier garantía («garantía», «años de garantía», «garantiza», «garantizan»: la da
// el fabricante, no la promete el catálogo); y lo que se pide aparte («sobre pedido», «bajo pedido»). Se busca sin
// acentos y sin distinguir mayúsculas.
const SELLER_VOICE = new RegExp([
  '\\bnuestr[oa]s?\\b',
  '\\b(?:ofrecemos|tenemos|contamos|invitamos|realizamos|recomendamos|presentamos|trabajamos|estamos|hemos|cubrimos|anadimos|necesitamos|hayamos'
    + '|somos|fabricamos|vendemos|enviamos|garantizamos|distribuimos|manejamos|brindamos|queremos|podemos|creemos)\\b',
  '\\bmas vendid[oa]s?\\b', '\\bfavorit[oa]s?\\b', '\\b(?:muy|mas) popular(?:es)?\\b', '\\bmuy (?:buscad|valorad|solicitad)[oa]s?\\b',
  '\\btiendas? en linea\\b', '\\bhaz tu (?:compra|pedido)\\b', '\\bcompras? (?:ahora|ya|en linea)\\b', '\\bcompr(?:alo|ala|alos|alas)\\b',
  '\\benvios?\\b', '\\bno (?:te )?pierdas?\\b', '\\bno busques? mas\\b', '\\b(?:el|la|los|las) mejor(?:es)?\\b',
  '\\bprecios? (?:accesibles?|bajos?|economicos?|competitivos?)\\b', '\\bcalidad de primera\\b', '\\b(?:llamanos|escribenos|contactanos|visitanos)\\b',
  '\\blo mejor\\b', '\\b(?:mas|muy|super|sumamente|altamente) rendidor(?:a|es|as)?\\b', '(?:^|[.!?…]\\s+)[¡¿"«]*rendidor(?:a|es|as)?(?=\\s*(?:[.!?…]|$))',
  '\\bunic[oa]s? (?:en|del) (?:el |su )?(?:mercado|tipo|clase)\\b', '\\b(?:el|la|los|las) unic[oa]s?\\b[^.]{0,60}\\bdel mercado\\b',
  '\\b(?:mas|mejor(?:es)?)\\b[^.]{0,60}\\bdel mercado\\b', '\\bnumero uno\\b', '\\bnumero 1 en ventas\\b', '\\b(?:el|la|los|las) preferid[oa]s? de\\b', '\\blider(?:es)? en\\b',
  '\\b(?:inigualable|insuperable|incomparable)s?\\b', '\\brevolucionari[oa]s?\\b',
  '\\b(?:excelente|maxima) calidad\\b', '\\bcalidad premium\\b', '\\b(?:la )?mas alta calidad\\b', '\\bprimera calidad\\b', '\\bcalidad superior\\b', '\\balta calidad\\b',
  '\\bproductos? estrella\\b', '\\btop en ventas\\b', '\\bmejor(?:es)? precios?\\b', '\\bpide(?:lo|la|los|las)? ya\\b',
  '\\b(?:el|la|los|las) [a-z]+ mas complet[oa]s?\\b', '\\bgarantias?\\b', '\\bgarantizan?\\b',
  '\\b(?:sobre|bajo) pedido\\b',
].join('|'), 'i');
/** El nombre de la regla del importador para la voz del vendedor, como lo cuenta el informe. */
export const SELLER_VOICE_RULE = 'voz del vendedor o frase de venta';
/** Lo que un texto dice con la voz del vendedor o como frase de venta, como está escrito, o '' si nada. */
export function sellerVoice(text) {
  const value = String(text ?? '');
  // Sin acentos, letra por letra y del mismo largo, para citar lo encontrado como está escrito.
  const folded = [...value].map(character => {
    const plain = character.normalize('NFD').replace(/\p{Diacritic}/gu, '');
    return plain.length === character.length ? plain : character;
  }).join('');
  const match = SELLER_VOICE.exec(folded);
  return match ? value.slice(match.index, match.index + match[0].length) : '';
}

/**
 * Lo que las reglas de redacción del sitio encuentran en un texto, con las mismas funciones que el validador usa para
 * ese campo (scripts/catalog-text.mjs): las reglas del escáner (`textFindings`; en una norma, sin R-RULE-04), un número
 * con forma de teléfono (salvo en un código), una dirección de correo y lo que no se publica del registro de
 * investigación; además, que esté limpio como lo pide el validador (`cleanQuery` y sin caracteres invisibles) y, salvo
 * en un código, la regla del importador de la voz del vendedor (`sellerVoice`). Cada regla una vez, con lo encontrado,
 * en este orden: quien cuenta un texto que se deja fuera lo cuenta bajo la primera.
 * @param {string} text el texto ya limpio
 * @param {'text' | 'code' | 'standard'} kind
 * @param {{ urls: string[], notes: string[] }} leaks lo que no se publica del registro (`registryLeaks`)
 * @returns {{ rule: string, found: string }[]}
 */
export function textProblems(text, kind, leaks) {
  const problems = [];
  const seen = new Set();
  const add = (rule, found) => {
    if (seen.has(rule)) return;
    seen.add(rule);
    problems.push({ rule, found });
  };
  if (cleanQuery(text) !== text || invisibleAt(text)) add('texto que no está limpio', text);
  for (const { id, title, found } of textFindings(text, { skip: kind === 'standard' ? ['R-RULE-04'] : [] })) add(`${id}, ${title}`, found);
  if (kind !== 'code') for (const match of phoneShapedNumbers(text)) add('R-RULE-24, número con forma de teléfono', match[0]);
  for (const address of emailAddresses(text)) add('R-RULE-24, dirección de correo', address);
  const { urls, notes } = registryFindings(text, leaks);
  for (const url of urls) add('R-RULE-13, enlace del registro de investigación', url);
  for (const note of notes) add('R-RULE-13, nota del registro de investigación', note);
  if (kind !== 'code' && sellerVoice(text)) add(SELLER_VOICE_RULE, sellerVoice(text));
  return problems;
}

/**
 * Cómo compara el catálogo dos modelos de una marca (`validateCatalog`, src/lib/catalog-policy.mjs): sin acentos, sin
 * los espacios de los extremos y en minúsculas; los guiones y los demás signos cuentan («AB-1» y «ab-1» son el mismo
 * modelo; «AB-1» y «AB1», no). tests/importar-identidad.test.mjs comprueba que da lo mismo que el validador.
 * @param {unknown} value
 */
export const modelKey = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

/** Cómo compara el sitio dos textos (nombres, etiquetas): `normalizeText`. */
export const sameText = (a, b) => normalizeText(a) === normalizeText(b);

/**
 * El identificador de un texto: sin acentos, en minúsculas, y cada tramo de lo que no es una letra inglesa o una cifra,
 * un guion («Arnés PC-100/K» → «arnes-pc-100-k»).
 * @param {unknown} value
 */
export const slugOf = value => normalizeText(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
