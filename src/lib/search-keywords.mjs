// @ts-check
// Las palabras de búsqueda de un producto: lo que su propia ficha publica y su nombre no dice («Guante 50MTC» es de
// carnaza y para soldar, y solo lo dice su descripción). Las calcula la compilación (src/pages/catalogo/indice.json.ts),
// las lleva el índice del catálogo (catalog-index.mjs) y la búsqueda las lee por debajo del nombre, la marca, el código,
// la categoría y las variantes (search.mjs, `searchText`).
//
// SOLO PARA COMPILACIÓN: ningún script del navegador lo importa (tests/build-mode.test.mjs, BUILD_ONLY); el navegador
// recibe las palabras ya elegidas. Sin datos ni APIs de Node o de Astro: funciones puras, con pruebas en
// tests/search-keywords.test.mjs.
//
// Reglas:
//   - Solo texto publicado en la ficha del producto: resumen, características, especificaciones y normas. Nada se
//     escribe a mano para un producto ni se deduce de otro.
//   - Solo palabras útiles para quien compra: las de `USEFUL_WORDS` (materiales, protección, uso, forma), los colores
//     de una frase que habla del color y las normas. El texto entero pesaría unos 90 KB más con gzip y haría que casi
//     cualquier palabra encontrara productos que no vienen al caso. Una palabra nueva se agrega a la lista.
//   - Lo que la ficha niega no cuenta: «libre de látex», «no fabricado con látex» o «más resistente que el látex» no
//     hacen de un guante uno de látex. De unas pocas palabras (`WITHOUT_WORDS`) la negación sí se guarda («sin polvo»).
//   - Un accesorio (su nombre no empieza por lo que es un producto y nombra otro después: «Clip para guantes», «Soporte
//     para careta») no lleva palabras: las de su ficha hablan del producto al que se pone.
//   - Lo que ya está en el nombre, la marca, el código, la categoría o una variante no se repite.
/** @import { PublicProduct } from '../types/site.ts' */
import { FILLER_WORDS, PRODUCT_WORD_MARK, searchText, singularForms, WITHOUT_PREFIX } from './search.mjs';
import { normalizeText } from './text.mjs';

/** Lo que `productKeywords` lee de un producto. @typedef {Pick<PublicProduct, 'name' | 'brandName' | 'code' | 'categoryIds' | 'categoryNames' | 'variants' | 'summary' | 'characteristics' | 'specifications' | 'standards'>} KeywordProduct */

/** @param {string} words */
const list = words => words.trim().split(/\s+/);

/** Las palabras que se guardan de una ficha: normalizadas y en singular; un adjetivo, en sus dos géneros. */
export const USEFUL_WORDS = Object.freeze(new Set([
  // Materiales
  ...list(`nitrilo latex neopreno pvc vinilo vinil poliuretano pu poliester nylon algodon kevlar aramida nomex dyneema carnaza cuero piel
    res cerdo cabra acrilico policarbonato hule caucho silicona goma espuma tyvek polietileno polipropileno hppe spandex lona
    mezclilla gabardina malla tela microfibra lana felpa aluminio acero inoxidable fibra vidrio carbon plastico termoplastico poliamida abs tpr eva`),
  // De qué protege y qué resiste
  ...list(`impacto golpe abrasion perforacion puncion pinchazo quemadura chispa salpicadura calor frio fuego flama incendio arco electrico
    electrica descarga ruido caida quimico quimica acido solvente aceite grasa hidrocarburo gas vapor humo polvo particula neblina niebla
    asbesto virus bacteria sangre fluido agua lluvia viento sol uv ultravioleta radiacion rayadura lumbar vibora`),
  // Cómo es
  ...list(`desechable reutilizable reusable lavable ajustable elastico elastica plegable impermeable respirable transpirable ligero ligera
    dielectrico dielectrica antiestatico antiestatica electrostatico electrostatica esd conductivo antiderrapante antideslizante antiempanante
    antiempano antivaho antirayadura antirrayadura antifatiga anticlavo ignifugo ignifuga retardante fr aluminizado aluminizada termico termica
    termoaislante reflejante reflectante reflectivo reflectiva visibilidad fluorescente esteril hipoalergenico hipoalergenica ambidiestro ambidiestra
    talco texturizado corrugado touchscreen agarre reforzado reforzada polarizado espejo sombra graduado prescripcion sobrelente ventilado ventilada
    ventilacion hermetico valvula cordon matraca ratchet cremallera casquillo puntera forro capucha gorro peto cierre bolsa cinturon barbiquejo
    portagafete gancho carabinero argolla retractil amortiguador posicionamiento ascenso descenso rescate confinado diadema concha buconasal
    bayoneta led solar`),
  // Para qué y para quién
  ...list(`soldador soldadura soldar construccion mineria minero automotriz mecanico metalmecanica petrolero petroquimica petroleo gasolina refineria
    agricultura jardineria carpinteria madera pintura alimento alimenticio alimenticia cocina carnicero laboratorio medico medica hospital quirurgico
    farmaceutico limpieza sanitario electricista electronica electronico ensamble almacen montacarga chofer conductor bombero topografo rescatista brigadista
    reportero ciclista motociclista pesca domestico hogar jardin vial trafico carretera estacionamiento noche altura techo escalera andamio torre poste
    visitante refrigeracion congelacion fundicion`),
]));

/** Colores: solo cuentan en una frase que habla del color («Color: amarillo», «disponible en rojo»). */
const COLOR_WORDS = new Set(list(`amarillo amarilla azul rojo roja verde blanco blanca negro negra naranja gris rosa cafe beige morado lima limon transparente
  claro clara oscuro oscura ambar plateado marino`));
const COLOR_SENTENCE = /\bcolor(?:es)?\b|\bdisponibles? en\b|\bmicas?\b|\blentes?\b/;

/** Palabras cuya ausencia también se busca («guantes sin polvo», «tapones sin cordón»): se guardan como una sola. */
export const WITHOUT_WORDS = Object.freeze(new Set(list('polvo talco latex silicona cordon valvula ventilacion forro costura manga capucha casquillo reflejante')));

/** Lo que es un producto, por categoría: con esto se sabe si un nombre dice lo que es y qué dice su ficha si no. */
const PRODUCT_WORDS = Object.freeze({
  manos: list('guante manga dedil munequera'),
  'ojos-y-cara': list('lente gafa anteojo goggle careta mica visor'),
  cabeza: list('casco gorra suspension'),
  respiratoria: list('respirador mascarilla mascara cartucho filtro autorrescatador'),
  auditiva: list('tapon orejera'),
  alturas: list('arnes eslinga autorretractil retractil cinturon anclaje bandola descensor'),
  ropa: list(`overol chaleco mandil delantal chamarra chaqueta impermeable gabardina capamanga pantalon camisa camisola playera bata cofia gorro capucha polaina
    traje sudadera faja rodillera munequera cubrezapato cubrebota escafandra peto`),
  calzado: list('bota botin borcegui zapato'),
  'vial-y-senalizacion': list('cono cinta poste banderin trafitambo cadena malla boya tope'),
  soldadura: list('guante careta mascara mandil chamarra chaqueta manga capucha polaina pantalon delantal'),
});
/** Lo que un nombre puede ser sin ser de la lista: un accesorio con nombre propio, o un conjunto. */
const OTHER_PRODUCT_WORDS = new Set(list(`barbiquejo barboquejo cabezal armazon talonera linea soporte sujetador kit juego combo paquete equipo sistema protector
  visera adaptador cordon lampara accesorio amortiguador poste punto cable polea clip dispensador bolsa estacion torq gte ropa`));
const ALL_PRODUCT_WORDS = new Set([...Object.values(PRODUCT_WORDS).flat(), ...OTHER_PRODUCT_WORDS]);

/** Después de una de estas palabras la ficha dice lo que el producto NO tiene. */
const NEGATION = /^(?:no|sin|libres?|exent[oa]s?|alergi[a-z]+|ni)$/;
/** Lo que puede haber entre la negación y la palabra negada («no fabricado con látex»). */
const NEGATION_GAP = new Set([...FILLER_WORDS, ...list('contiene contienen fabricado fabricada fabricados hecho hechos es son tiene lleva incluye requiere partes')]);
/** Una lista negada sigue: «libre de látex y polvo», «látex de caucho natural». */
const NEGATION_CONTINUES = new Set(['y', 'ni', 'o', 'e', 'u', 'de']);

/** Las normas que un comprador escribe: «NOM-113-STPS-2009», «EN 388», «Z87.1», «N95». */
const STANDARDS = [
  { pattern: /\bnom[- ](\d{3}(?:-[a-z]+)?(?:-\d{4})?)/g, word: (/** @type {string[]} */ match) => `nom${match[1].replace(/-/g, '')}` },
  { pattern: /\ben(?: iso)?[- ]?(\d{3,5})\b/g, word: (/** @type {string[]} */ match) => `en${match[1]}` },
  { pattern: /\b(z\d{2,3}(?:\.\d+)?|k?n95|n9[09]|n100|p100|nfpa|niosh)\b/g, word: (/** @type {string[]} */ match) => match[1] },
];
/** Un guante o una prenda que resiste el corte, con las palabras de su ficha; no el corte de una prenda («corte recto»). */
const CUT_RESISTANT = /\banticorte\b|\b(?:resisten[a-z]+|proteccion|protege|riesgo)(?: [a-z]+){0,4} cortes?\b|\bnivel(?: de)? corte:? (?:nivel )?a?[2-9]\b|\bcorte(?: nivel)? a[2-9]\b/;

/** El nivel de corte de una norma: «nivel corte: A3», «corte nivel A2», «ANSI A5». */
const CUT_LEVEL = /\b(?:corte|ansi)(?:[ :/]+(?:nivel|ansi|isea|al|de))*[ :]+(a[1-9])\b/g;

/** Las formas de una palabra de la ficha: como está, en singular y sin su última «s». @param {string} word */
const formsOf = word => [word, ...singularForms(word), ...(word.endsWith('s') ? [word.slice(0, -1)] : [])];
/** La primera forma de `word` que está en `words`. @param {string} word @param {ReadonlySet<string>} words */
const inWords = (word, words) => formsOf(word).find(form => words.has(form));
const wordsOf = (/** @type {string} */ text) => text.match(/[\p{L}\p{N}]+/gu) ?? [];
/** Las palabras de una frase y sus comas, que cierran una negación. */
const wordsAndCommas = (/** @type {string} */ text) => text.match(/[\p{L}\p{N}]+|,/gu) ?? [];

/**
 * Los textos publicados de una ficha, normalizados: el resumen, cada característica, cada especificación («material:
 * nitrilo») y cada norma.
 * @param {KeywordProduct} product
 */
const publishedTexts = product => [
  product.summary, ...product.characteristics, ...product.specifications.map(({ name, value }) => `${name}: ${value}`), ...product.standards,
].map(text => normalizeText(text).replace(/\banti[- ](?=[a-z])/g, 'anti'));

/**
 * Qué producto dice ser un nombre: la primera palabra de producto antes de «para», «de» o «con» (`head`), y si después
 * nombra otra (`other`: en un accesorio, el producto al que se pone).
 * @param {string} name
 */
function nameKind(name) {
  const words = wordsOf(normalizeText(name));
  const cut = words.findIndex(word => FILLER_WORDS.has(word));
  const head = (cut === -1 ? words : words.slice(0, cut)).map(word => inWords(word, ALL_PRODUCT_WORDS)).find(Boolean) ?? '';
  const nouns = new Set(Object.values(PRODUCT_WORDS).flat());
  const other = words.slice(1).some(word => inWords(word, nouns));
  return { head, accessory: other && (head === '' || OTHER_PRODUCT_WORDS.has(head)) };
}

/**
 * Las palabras útiles que afirma una frase (y las que dice que faltan, con `WITHOUT_PREFIX`).
 * @param {string} sentence
 * @returns {string[]}
 */
function sentenceWords(sentence) {
  const words = wordsAndCommas(sentence);
  const colors = COLOR_SENTENCE.test(sentence);
  /** @type {string[]} */
  const result = [];
  /** La negación abierta: la palabra que la abrió y cuántas palabras que no dicen nada van desde ella. */
  let negation = '';
  let gap = 0;
  for (const [at, word] of words.entries()) {
    if (word === ',') {
      negation = '';
    } else if (NEGATION.test(word)) {
      negation = word;
      gap = 0;
    } else if (word === 'que' && /^(?:el|la|los|las)$/.test(words[at + 1] ?? '')) {
      // Una comparación: «más resistente que el látex».
      negation = word;
      gap = 1;
    } else {
      const useful = inWords(word, USEFUL_WORDS) ?? (colors ? inWords(word, COLOR_WORDS) : undefined);
      const without = inWords(word, WITHOUT_WORDS);
      if (!negation) {
        if (useful) result.push(useful);
      } else if (useful || without) {
        if (without && /^(?:sin|libres?|exent[oa]s?)$/.test(negation)) result.push(`${WITHOUT_PREFIX}${without}`);
        if (!NEGATION_CONTINUES.has(words[at + 1] ?? '')) negation = '';
      } else if (!NEGATION_GAP.has(word) && !NEGATION_CONTINUES.has(word)) {
        gap += 1;
        if (gap >= 2) negation = '';
      }
    }
  }
  return result;
}

/**
 * Las palabras de búsqueda de un producto, en orden y sin repetir (ver las reglas arriba). La primera puede ser lo que
 * el producto es, si su nombre no lo dice («TORRENT BH111» → «lente»), con `PRODUCT_WORD_MARK` al final.
 * @param {KeywordProduct} product
 * @returns {string[]}
 */
export function productKeywords(product) {
  const { head, accessory } = nameKind(product.name);
  if (accessory) return [];
  const own = searchText(product);
  /** @type {Set<string>} */
  const found = new Set();
  const texts = publishedTexts(product);
  for (const text of texts) {
    if (CUT_RESISTANT.test(text)) found.add('anticorte');
    for (const [, level] of text.matchAll(CUT_LEVEL)) found.add(level);
    for (const { pattern, word } of STANDARDS) for (const match of text.matchAll(pattern)) found.add(word(match));
    for (const sentence of text.split(/[.;•()¶](?:\s|$)/)) for (const word of sentenceWords(sentence)) found.add(word);
  }
  const keywords = [...found].filter(word => (word.length > 2 ? !own.includes(word) : !own.split(/[^a-z0-9]+/).includes(word))).sort();
  if (head) return keywords;
  // El nombre no dice qué es: lo dice la primera palabra de producto de su categoría en su ficha.
  const expected = new Set(product.categoryIds.flatMap(id => PRODUCT_WORDS[/** @type {keyof typeof PRODUCT_WORDS} */ (id)] ?? []));
  const said = texts.flatMap(wordsOf).map(word => inWords(word, expected)).find(Boolean);
  return said ? [`${said}${PRODUCT_WORD_MARK}`, ...keywords.filter(word => word !== said)] : keywords;
}
