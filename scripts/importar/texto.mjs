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
import { cleanQuery, normalizeCode, normalizeText } from '../../src/lib/text.mjs';
import { invisibleAt } from '../../src/lib/catalog-policy.mjs';
import { emailAddresses, phoneShapedNumbers, registryFindings, textFindings } from '../scan-dist.mjs';

/** Las marcas registradas que se quitan de un texto: ™ ® ©. */
const MARKS = /[™®©]/g;
/** Una marca registrada entre dos letras («Pro®Kevlar»): se quita y deja un espacio, como en «Pro Kevlar». */
const MARK_BETWEEN_LETTERS = /(?<=\p{L})[™®©]+(?=\p{L})/gu;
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
 * Un texto del fabricante limpio, sin reparar: cada línea sin su viñeta, sin ™ ® © (entre dos letras dejan un espacio:
 * «Pro®Kevlar», «Pro Kevlar»), el espacio de no separación como espacio, sin los caracteres que no se ven, y después `cleanQuery` (una línea, un solo espacio entre palabras).
 * @param {unknown} value
 * @returns {string}
 */
export function cleanLines(value) {
  if (typeof value !== 'string') return '';
  const lines = value.split(/\r\n|\r|\n/).map(line => line.replace(BULLET, ''));
  return cleanQuery(lines.join('\n').replace(MARK_BETWEEN_LETTERS, ' ').replace(MARKS, '').replace(/ /g, ' ').replace(IGNORABLE, ''));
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
 * Las líneas de un texto, en orden, cada una reparada (el texto entero, como `readText`) y limpia: '' la vacía y la que
 * es solo una viñeta, que cortan una frase partida (`lineGroups`). Si un tramo roto del texto no se puede reparar, el
 * texto es una sola línea '': no se usa ninguna.
 * @param {unknown} value
 * @returns {string[]}
 */
export function textLines(value) {
  const raw = typeof value === 'string' ? value : '';
  const repair = repairText(raw);
  if (repair.broken) return [''];
  return repair.text.split(/\r\n|\r|\n/).map(cleanLines);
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

// Dónde termina y dónde empieza una frase dentro de un texto del fabricante, y dónde una línea sigue en la siguiente. Lo
// usan las dos partes del importador que cortan o juntan un texto: la descripción y las características (contenido.mjs)
// y la prueba de origen (origen.mjs). Así el importador nunca escribe un corte que la prueba no acepta, y la prueba no
// acepta un corte que cambia lo que dice el texto.
/** El signo con que termina una frase («.», «!» o «?», uno o más) y lo que la cierra. */
const SENTENCE_MARK = /([.!?]+)["'”’»)\]]*$/u;
/** Los signos que abren una frase: «¿», «¡», comillas, un paréntesis o un corchete. */
const OPENING = '¿¡"“«(\\[‘\'';
/**
 * Las abreviaturas: una lista cerrada, escrita como en la página (con sus mayúsculas y sus acentos), sin el punto final.
 * Las primeras son las de siempre; las demás salen de las ocho descargas («máx.», «min.», «ref.», «uds.», «diam.»,
 * «EE.UU.»…). Una unidad («m.», «cm.», «mts.», «kg.») o «etc.» no es una abreviatura: termina una frase cuando lo que
 * sigue empieza otra.
 */
export const ABBREVIATIONS = Object.freeze(['p', 'pág', 'págs', 'No', 'Núm', 'núm', 'aprox', 'Aprox', 'approx', 'pulg', 'Ref', 'ref', 'Mod', 'Ej', 'ej', 'Fig',
  'Tel', 'Art', 'Vol', 'vol', 'Sr', 'Sra', 'Dr', 'Ing', 'Lic', 'Cía', 'vs', 'máx', 'max', 'Max', 'mín', 'min', 'Min', 'MIN', 'uds', 'diam', 'EE.UU', 'St']);
const ABBREVIATION_SET = new Set(ABBREVIATIONS);
/** La palabra que va justo antes de `index`, sin los signos que la abren («(ref» da «ref»; «EE.UU» queda entera). */
const wordBefore = (text, index) => (/\S*$/u.exec(text.slice(0, index))?.[0] ?? '').replace(new RegExp(`^[${OPENING}]+`, 'u'), '');

/** Las palabras que niegan, sin acentos y en minúsculas: un rótulo que lleva una no da su campo solo. */
export const NEGATION_WORDS = Object.freeze(['no', 'ni', 'sin', 'nunca', 'jamas', 'tampoco', 'ningun', 'ninguna', 'ninguno', 'nada', 'excepto', 'salvo',
  'prohibido', 'prohibida', 'prohibidos', 'prohibidas']);
const fold = text => String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const NEGATION = new RegExp(`(?:^|[^a-z0-9])(?:${NEGATION_WORDS.join('|')})(?![a-z0-9])`);
/** ¿Lleva el texto una negación («No recomendado para», «Sin», «NUNCA», «Jamás», «Prohibido»)? */
export const negates = text => NEGATION.test(fold(text));
/** ¿Empieza el texto con una palabra que niega («No.», «¡Nunca!»)? */
const startsWithNegation = text => {
  const word = new RegExp(`^\\s*[${OPENING}]*(\\p{L}+)`, 'u').exec(text)?.[1];
  return word !== undefined && NEGATION_WORDS.includes(fold(word));
};

/**
 * ¿Termina una frase de `text` en `end`? Lo de antes termina con «.», «!» o «?» (y lo que la cierra), y es el final del
 * texto o lo sigue un espacio y lo que empieza otra frase: con «.» o «!», una mayúscula, una cifra o un signo que abre
 * («¿», «¡», comillas, un paréntesis); con «?», una mayúscula (con o sin un signo que abre delante) que no es una
 * negación: «¿Apto para chispa? No.» es una sola frase, con su respuesta. No termina una frase: el punto de «3.5» (no lo
 * sigue un espacio), un punto seguido de una minúscula («1.83 m. de largo»), el de una abreviatura de la lista
 * (`ABBREVIATIONS`: «p.», «No.», «aprox.», «máx.»), ni unos puntos suspensivos («...»; «…» no es el signo de una frase).
 * @param {string} text
 * @param {number} end
 */
export function sentenceEndsAt(text, end) {
  const head = text.slice(0, end);
  const match = SENTENCE_MARK.exec(head);
  if (!match) return false;
  const mark = match[1];
  if (mark.includes('..')) return false;
  if (mark === '.' && ABBREVIATION_SET.has(wordBefore(head, match.index))) return false;
  const rest = text.slice(end);
  if (rest.trim() === '') return true;
  if (mark.includes('?')) return new RegExp(`^\\s+[${OPENING}]*\\p{Lu}`, 'u').test(rest) && !startsWithNegation(rest);
  return new RegExp(`^\\s+[${OPENING}\\p{Lu}\\p{N}]`, 'u').test(rest);
}

/** ¿Empieza una frase de `text` en `start`? Es el principio del texto, o lo de antes es el final de una frase y un espacio. */
export function sentenceStartsAt(text, start) {
  if (start === 0) return true;
  const before = text.slice(0, start);
  return sentenceEndsAt(text, before.replace(/\s+$/u, '').length);
}

/**
 * Las palabras que dejan una línea abierta cuando la terminan: los artículos, las preposiciones, las conjunciones, «que»
 * y «como» (sin acentos y en minúsculas), y las palabras que niegan.
 */
export const OPEN_WORDS = Object.freeze([
  'el', 'la', 'los', 'las', 'lo', 'un', 'una', 'unos', 'unas', 'al', 'del',
  'a', 'ante', 'con', 'contra', 'de', 'desde', 'durante', 'en', 'entre', 'hacia', 'hasta', 'mediante', 'para', 'por', 'segun', 'sin', 'sobre', 'tras', 'versus', 'via',
  'y', 'e', 'o', 'u', 'ni', 'pero', 'sino', 'aunque', 'porque', 'que', 'como', 'cuando', 'donde', 'mientras',
  ...NEGATION_WORDS,
]);
const OPEN_SET = new Set(OPEN_WORDS);
/**
 * ¿Termina la línea en una palabra de `OPEN_WORDS`? Una de una sola letra («a», «y», «o», «e», «u») solo en minúscula:
 * en mayúscula al final de una línea es el nombre de una clase o de un tipo («Clase E», «Tipo A»), no una conjunción.
 */
const endsOpen = line => {
  const word = /([\p{L}\p{N}]+)$/u.exec(line)?.[1];
  return word !== undefined && OPEN_SET.has(fold(word)) && (word.length > 1 || word === word.toLowerCase());
};
/** ¿Está la línea toda en mayúsculas (lleva letras y ninguna minúscula)? */
const allUpper = line => /\p{Lu}/u.test(line) && !/\p{Ll}/u.test(line);

/**
 * ¿La línea `next` sigue la frase que la página partió al final de `previous`? `previous` no termina una frase
 * (`sentenceEndsAt`) y termina en una coma, en «:» o en una palabra de `OPEN_WORDS` («de», «y», «que», «no», «sin»…; la
 * de una letra, solo en minúscula):
 * «Soporta una carga de» / «3.5 toneladas», «Este guante no» / «Protege contra chispa», «No recomendado para:» /
 * «Soldadura de arco»; o las dos líneas están en mayúsculas y las líneas en mayúsculas que siguen llegan, sin una
 * línea vacía, a una que termina una frase («ESTE GUANTE SINTÉTICO ES» / «APTO PARA SOLDAR.»): en mayúsculas no se ve
 * dónde empieza una frase, pero una lista en mayúsculas («PUÑO TEJIDO» / «PALMA LISA», códigos, títulos) nunca
 * termina una frase y no se une. Y una
 * pregunta sigue en la línea de su respuesta cuando la respuesta empieza con una negación («¿Apto para chispa?» /
 * «No.»). Una línea que termina en otra palabra, sin signo final, sigue en la siguiente si esta empieza con minúscula
 * (con lo que abre delante: comillas, «(», «¿», «¡»): la página partió la frase («…partida» / «en dos líneas»). Si la
 * siguiente empieza con mayúscula o una cifra, es un elemento de una lista y queda sola; también la de una frase que la
 * página partió después de una palabra cualquiera antes de una mayúscula o una cifra («…no resiste» / «300 grados»),
 * que el importador no puede distinguir de dos elementos.
 * @param {string} previous
 * @param {string} next
 * @param {string[]} [after] las líneas que siguen a `next` ('' la vacía), para una frase en mayúsculas
 * @param {{ lowercaseJoins?: boolean }} [options] `lowercaseJoins: false` (el ajuste de la marca): una línea que empieza
 *   con minúscula no sigue por eso la anterior; las demás reglas, igual
 */
export function continuesLine(previous, next, after = [], { lowercaseJoins = true } = {}) {
  if (!previous || !next) return false;
  if (sentenceEndsAt(previous, previous.length)) return /\?["'”’»)\]]*$/u.test(previous) && startsWithNegation(next);
  if (/[,:]$/u.test(previous) || endsOpen(previous)) return true;
  // Una línea que empieza con minúscula después de una que no termina su frase sigue esa frase: la página la partió.
  if (lowercaseJoins && /^["'“‘«(¿¡]*\p{Ll}/u.test(next)) return true;
  if (!allUpper(previous)) return false;
  for (const line of [next, ...after]) {
    if (!line || !allUpper(line)) return false;
    if (sentenceEndsAt(line, line.length)) return true;
  }
  return false;
}

/** Cómo se unen las líneas de un texto de una marca (`continuesLine`): `lowercaseJoins: false` en su configuración. */
export const joinOptions = settings => ({ lowercaseJoins: settings?.lowercaseJoins !== false });

/**
 * Las líneas o los párrafos de un texto (el resumen, la descripción, las características), juntados donde la página
 * partió una frase (`continuesLine`): cada grupo es una pieza, sus líneas unidas con un espacio, y ninguna de sus
 * líneas es una pieza sola. Una línea vacía (o solo una viñeta, o con caracteres rotos que no se reparan) corta: no hay
 * frase que siga del otro lado. Un grupo con una línea que la configuración dice rota (`isBroken`) está roto entero.
 * @param {string[]} lines las líneas ya limpias, '' la vacía o la que no se puede usar
 * @param {(line: string) => boolean} [isBroken]
 * @param {(index: number) => boolean} [joins] en lugar de `continuesLine`: ¿la línea `index` sigue el elemento de la
 *   anterior? (`bulletJoins`). La línea vacía corta igual.
 * @param {{ lowercaseJoins?: boolean }} [options] para `continuesLine`
 * @returns {{ text: string, lines: number, first: number, last: number, broken: boolean }[]} `first` y `last`: el
 *   número de su primera y su última línea en `lines`
 */
export function lineGroups(lines, isBroken = () => false, joins = undefined, options = {}) {
  const groups = [];
  lines.forEach((line, i) => {
    if (!line) return;
    const group = groups.at(-1);
    if (group && group.last === i - 1 && (joins ? joins(i) : continuesLine(lines[i - 1], line, lines.slice(i + 1), options))) {
      group.text = `${group.text} ${line}`;
      group.lines += 1;
      group.last = i;
      group.broken ||= isBroken(line);
    } else groups.push({ text: line, lines: 1, first: i, last: i, broken: isBroken(line) });
  });
  return groups;
}

/** ¿Empieza la línea, como se bajó, con una viñeta («•» y las demás que quita `cleanLines`)? */
export const startsWithBullet = value => typeof value === 'string' && BULLET.test(value);

/**
 * Los elementos de una lista con viñetas (`bulletItems` en la configuración): si alguna línea bajada lleva viñeta, una
 * línea sin viñeta sigue el elemento de la anterior y una con viñeta empieza otro, para `lineGroups`. Si ninguna la
 * lleva, `undefined`: la lista sigue la regla de siempre (`continuesLine`).
 * @param {unknown[]} rawLines las líneas como se bajaron, una por elemento
 * @returns {((index: number) => boolean) | undefined}
 */
export function bulletJoins(rawLines) {
  if (!rawLines.some(startsWithBullet)) return undefined;
  return index => !startsWithBullet(rawLines[index]);
}

/**
 * ¿Es la línea (limpia) un encabezado de la descripción (`descriptionLines`)? Termina en «:» y no niega: «Función:»,
 * «Características:». Una línea como «No apto para:» no es un encabezado: sigue en la siguiente (`continuesLine`).
 */
export const isHeading = line => /:$/u.test(line) && !negates(line);

/**
 * ¿Sigue el texto del grupo `a` en el grupo `b` (`lineGroups`) dentro de un mismo texto (las líneas del resumen, o las de
 * un párrafo de la descripción)? Solo si `b` va justo después de `a` (sin una línea vacía entre los dos), ninguno está
 * roto, y donde termina `a` termina una frase del texto unido (`sentenceEndsAt`): la descripción cruza de un grupo al
 * siguiente solo ahí, y la prueba de origen acepta solo esos cruces.
 * @param {{ text: string, last: number, broken: boolean }} a
 * @param {{ text: string, first: number, broken: boolean } | undefined} b
 */
export function groupsFlow(a, b) {
  return Boolean(b) && b.first === a.last + 1 && !a.broken && !b.broken && sentenceEndsAt(`${a.text} ${b.text}`, a.text.length);
}

// La voz del vendedor y las frases de venta: una regla del importador, no del escáner del sitio. El texto de una tienda
// habla por ella («nuestros cinturones», «el más vendido», «visita nuestra tienda en línea») y en el sitio parecería que
// habla Sercom Active. La lista sale de lo que publican las ocho marcas: la primera persona del plural (los posesivos y
// los verbos que usan), y las frases de venta: «más vendido», «favorito», «muy popular», «muy buscado», «tienda en
// línea», «adquirir en línea», «comprar en línea», «pedir en línea», «haz tu compra», «compra ahora», «envíos», «no te
// pierdas», «no busque más», «el mejor», «lo mejor», «precio accesible», «calidad de primera» y los llamados a contactar a la tienda; las afirmaciones que no se pueden probar
// («el más rendidor», «rendidor» como frase entera o con «muy» o «más», «único en el mercado», «el único… del mercado»,
// «los más… del mercado», «número uno», «número 1 en ventas», «el preferido de», «líder en», «inigualable», «insuperable»,
// «incomparable», «revolucionario», «excelente calidad», «calidad premium», «la más alta calidad», «máxima calidad»,
// «primera calidad», «calidad superior», «alta calidad», «producto estrella», «top en ventas», «mejor precio», «pídelo
// ya», «el producto más completo»); cualquier garantía («garantía», «años de garantía», «garantiza», «garantizan»,
// «garantizado», «garantizada», «garantizados», «garantizadas», «garantizar»: la da el fabricante, no la promete el
// catálogo); lo que se pide aparte («sobre pedido», «bajo pedido»); y el dinero, porque el sitio no muestra precios y
// dice que los productos se muestran sin precio: las palabras «precio», «costo», «presupuesto» y «asequible» (y sus
// plurales) y «dinero» («con un precio que se adapta», «costo de propiedad bajo», «No necesita gastar dinero», «una
// opción asequible»). «Económico» no está: en estos catálogos nombra un peso o un grado del producto, no un
// precio. Se busca sin acentos y sin distinguir mayúsculas, como palabras: «presupuestarias»
// no cuenta. El texto que las tiene se deja fuera entero; nunca se reescribe.
const SELLER_VOICE = new RegExp([
  '\\bnuestr[oa]s?\\b',
  '\\b(?:ofrecemos|tenemos|contamos|invitamos|realizamos|recomendamos|presentamos|trabajamos|estamos|hemos|cubrimos|anadimos|necesitamos|hayamos'
    + '|somos|fabricamos|vendemos|enviamos|garantizamos|distribuimos|manejamos|brindamos|queremos|podemos|creemos)\\b',
  '\\bmas vendid[oa]s?\\b', '\\bfavorit[oa]s?\\b', '\\b(?:muy|mas) popular(?:es)?\\b', '\\bmuy (?:buscad|valorad|solicitad)[oa]s?\\b',
  '\\btiendas? en linea\\b', '\\b(?:adquirir|comprar|pedir) en linea\\b', '\\bhaz tu (?:compra|pedido)\\b', '\\bcompras? (?:ahora|ya|en linea)\\b', '\\bcompr(?:alo|ala|alos|alas)\\b',
  '\\benvios?\\b', '\\bno (?:te )?pierdas?\\b', '\\bno busques? mas\\b', '\\b(?:el|la|los|las) mejor(?:es)?\\b',
  '\\bprecios? (?:accesibles?|bajos?|economicos?|competitivos?)\\b', '\\bcalidad de primera\\b', '\\b(?:llamanos|escribenos|contactanos|visitanos)\\b',
  '\\blo mejor\\b', '\\b(?:mas|muy|super|sumamente|altamente) rendidor(?:a|es|as)?\\b', '(?:^|[.!?…]\\s+)[¡¿"«]*rendidor(?:a|es|as)?(?=\\s*(?:[.!?…]|$))',
  '\\bunic[oa]s? (?:en|del) (?:el |su )?(?:mercado|tipo|clase)\\b', '\\b(?:el|la|los|las) unic[oa]s?\\b[^.]{0,60}\\bdel mercado\\b',
  '\\b(?:mas|mejor(?:es)?)\\b[^.]{0,60}\\bdel mercado\\b', '\\bnumero uno\\b', '\\bnumero 1 en ventas\\b', '\\b(?:el|la|los|las) preferid[oa]s? de\\b', '\\blider(?:es)? en\\b',
  '\\b(?:inigualable|insuperable|incomparable)s?\\b', '\\brevolucionari[oa]s?\\b',
  '\\b(?:excelente|maxima) calidad\\b', '\\bcalidad premium\\b', '\\b(?:la )?mas alta calidad\\b', '\\bprimera calidad\\b', '\\bcalidad superior\\b', '\\balta calidad\\b',
  '\\bproductos? estrella\\b', '\\btop en ventas\\b', '\\bmejor(?:es)? precios?\\b', '\\bpide(?:lo|la|los|las)? ya\\b',
  '\\b(?:el|la|los|las) [a-z]+ mas complet[oa]s?\\b', '\\bgarantias?\\b', '\\bgarantizan?\\b', '\\bgarantizad[oa]s?\\b', '\\bgarantizar\\b',
  '\\b(?:sobre|bajo) pedido\\b',
  '\\b(?:precio|costo|presupuesto|asequible)s?\\b', '\\bdineros?\\b',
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
 * Cómo compara el catálogo dos modelos de una marca (`validateCatalog`, src/lib/catalog-policy.mjs): como el sitio
 * compara códigos (`normalizeCode`): sin acentos, en minúsculas y sin espacios, guiones ni otros signos («AB-1», «ab-1»,
 * «AB 1» y «AB1» son el mismo modelo). tests/importar-identidad.test.mjs comprueba que da lo mismo que el validador.
 * @param {unknown} value
 */
export const modelKey = value => normalizeCode(String(value ?? ''));

/**
 * Un código como palabra del texto, para buscarlo en una descripción (`otherModelsOf`): sin acentos, sin los espacios de
 * los extremos y en minúsculas, con sus guiones («SIN-30» es el principio de «SIN-30-G», y «SIN-3» no).
 * @param {unknown} value
 */
export const codeWordKey = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

/** Cómo compara el sitio dos textos (nombres, etiquetas): `normalizeText`. */
export const sameText = (a, b) => normalizeText(a) === normalizeText(b);

/**
 * El identificador de un texto: sin acentos, en minúsculas, y cada tramo de lo que no es una letra inglesa o una cifra,
 * un guion («Arnés PC-100/K» → «arnes-pc-100-k»).
 * @param {unknown} value
 */
export const slugOf = value => normalizeText(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
