// MCR Safety: lo que publica su tienda de México y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// El código es el «SKU». Dos pares de páginas comparten uno: las páginas «GK-31W+» y «GK-15GT+» son otros productos, y
// la configuración da su código por su dirección, como lo escriben sus títulos.
//
// El título es «código - nombre - rasgo - rasgo…», en piezas separadas por « - » (`titleSeparator`). El código se
// quita del principio con el separador que lo sigue (también escrito «SIN-1 -Nombre», o sin separador: «SIN-1 Nombre»);
// una primera pieza que no empieza con el código («Serie SIN-1», «SIN-1+») se quita entera. El nombre es la pieza que
// sigue, sin su punto final, seguida del código cuando no lo lleva; las piezas que quedan son las características, cada
// una entera: nunca se une con la siguiente. Un título que es solo el código no da nombre: el producto se retiene.
//
// La descripción mezcla líneas cortas que repiten las piezas del título, encabezados y párrafos; se usa solo el primer
// párrafo de prosa: empieza con mayúscula, una cifra o un signo que abre, termina en «.», «!» o «?», pasa de 80
// caracteres y no es una pieza del título. Nada más de la descripción se usa (algunas líneas cortas son mitades de una
// frase que la página parte).
//
// La tabla está casi toda en inglés: solo entran las filas con un nombre de la lista en español. Las variantes son las
// opciones de cada selector, no sus combinaciones: un producto con dos selectores o más no lleva variantes.
//
// Las páginas con la plantilla de las líneas hechas en México (los encabezados «BENEFICIOS», «OPERACIÓN» y
// «LIMITACIONES DE USO», y la fila «Clasificación» con el nombre de la línea) quedan fuera por decisión de quien dirige
// el proyecto del 17 de diciembre de 2026: el registro de investigación pedía revisar en el catálogo de esta marca la
// exclusión de la empresa que el proyecto excluye, y esas líneas podían ser suyas. El informe las cuenta aparte, como
// las de fuera de las diez categorías.
import { readText } from '../texto.mjs';

/** El separador de las piezas del título. */
const SEPARATOR = ' - ';
/** El encabezado de la plantilla de las líneas hechas en México. */
const MEXICAN_LINES_HEADING = 'BENEFICIOS';
/** Por qué quedan fuera las páginas de las líneas hechas en México. */
const MEXICAN_LINES_DECISION = 'fuera por decisión de quien dirige el proyecto (17 de diciembre de 2026)';

export const settings = {
  approvedOn: '2026-11-23',
  modelLabels: ['SKU'],
  titleSeparator: SEPARATOR,
  modelByUrl: {
    'https://www.mcrsafety.com.mx/gk-31w-m': 'GK-31W+',
    'https://www.mcrsafety.com.mx/gk-15gt-u': 'GK-15GT+',
  },
  hold: [
    { model: 'UT2953', reason: 'Su página está en inglés: ningún texto se puede publicar.' },
    { model: 'SX101XSHN', reason: 'Su título, después del código, es una frase de la descripción (empieza «Producto desechable»), no un nombre.' },
  ],
  // El título de la página «22» es una frase («Los Goggles de Seguridad Serie 22 Brindan…»): el nombre empieza con lo
  // que el producto es, como lo dice su título. Los nombres que dicen otro producto: unos guantes y unas mangas para
  // soldar se llaman «Ropa para Soldadura»; un mandil, un delantal, unas mangas y unos jeans, «Equipo para Soldar»,
  // «Equipo de soldadura» o «Equipo FR» (se lee como una máquina o un equipo); una manga, «Tela de Mezclilla»; y el
  // soporte de una careta, «Arnés» (se lee como el de trabajo en alturas). Su nombre es lo que su página dice que son
  // («Guantes de Trabajo para Soldadura», «Mangas con Correa», «La manga SX39818», «Mandil para Soldar», «Delantal de
  // soldador», «Jeans FR»; el soporte, como sus páginas hermanas: «Soporte para Careta»), seguido del código. Dos nombres
  // más: el de SX9420KN trae una palabra cortada, y el de 96799 dice que su tejido es negro (el de 96799B) cuando su página
  // dice que es blanco y su foto lo muestra.
  nouns: {
    SX9420KN: 'Guante', 96799: 'Guantes Shogun',
    22: 'Goggles de Seguridad', 4500: 'Guantes', '38423MW': 'Mangas', 39142: 'Mandil', 39423: 'Mangas', 39136: 'Delantal', P2D: 'Jeans',
    SX39818: 'Manga', 103: 'Soporte para careta',
  },
  // Los nombres que no dicen qué es el producto (una línea: «MCR Safety CutPro», «Serie Black Jack», «Ninja Therma
  // Force»; un material: «Algodón/Poliéster de 7 Ga.»): antes va lo que su página (o, para unas mangas, sus páginas
  // hermanas) dice que son: «Guantes de Trabajo…», «Mangas Resistentes al Corte…», «Lentes de Seguridad…», «Goggles de
  // Seguridad…», «Soporte para Careta…», «guante», «manga».
  nounsBeforeName: {
    ...Object.fromEntries(['3601SKHV', 4501, 4600, 4850, 6632, 6852, 6944, 6948, 6950, '9178NF', '9178NFO', '92718PU', '9273HV', '92743BP', '92743LT',
      '92743PU', 92754, '92754BP', '92755PU', 92783, 9350, 9362, 9363, 9366, 9370, '9370KF', 9375, '9379BP', 9380, 9381, 93840, 93860, 93861,
      93867, 96715, 9672, '9672DT5PU', '96731HV', 96782, 9687, 9761, '9818NF', 'N9676G', 'N9677', 'N96780', 'N9690TC'].map(code => [code, 'Guantes'])),
    ...Object.fromEntries([9307, 9318, '9318D7MT', '9318D7T', '9318K7', '9370 SLEEVE', 9371, '9371TE', 9372, '93724T', 9374, '9374TL', 9378, '9378E',
      '9378KCT', '9378KF', '9378KFT', '9378T', '9378TE', '9378TES', 9379, '9379KCT'].map(code => [code, 'Mangas'])),
    ...Object.fromEntries(['SX101HLH', 'SX101HLVF', 'SX190LD2', 'SX200LH', 'SX200LNX', 'SX9506MHC', 'SX9637'].map(code => [code, 'Guante'])),
    ...Object.fromEntries(['SX9378E', 'SX9378KCT', 'SXA9378T'].map(code => [code, 'Manga'])),
    BK1: 'Lentes', OG1: 'Lentes', RP3: 'Lentes', RT1: 'Lentes', RP1: 'Goggles', 483000: 'Soporte para careta',
  },
  descriptionFrom: 'description',
  oneSelector: true,
  // Los nombres de fila en español. «Clasificación» no entra: su valor es el nombre de una línea de producto, no una
  // especificación.
  specNames: ['Textura primaria', 'Destreza', 'Condición de Temperatura', 'Exposición líquida', 'Cantidad por Caja', 'Hecho en México',
    'Condiciones de Uso', 'Disponible con TCR', 'Nivel de Resistencia al Corte'],
  normSpecs: ['Certificación NOM'],
  // Una característica que la página publica en inglés (el nombre de un tejido, solo): se deja fuera por su huella; el
  // sitio está en español. Las que lo nombran en una frase en español quedan.
  englishTexts: [
    { sha256: '7fcb1f71c03ec6474d249a1e367d01525bfc90da0813c09d85e26851e685325e', products: ['9475M'], reason: 'Una característica que es solo el nombre en inglés de un tejido.' },
  ],
  categories: {
    'Protección de brazos y manos': { categoryIds: ['manos'] },
    'Usos Generales': { categoryIds: ['manos'] },
    Automotriz: { categoryIds: ['manos'] },
    'Protección ocular y facial': { categoryIds: ['ojos-y-cara'] },
    Vestimenta: { categoryIds: ['ropa'] },
    Soldadura: { categoryIds: ['soldadura'] },
    'Guantes de soldadura': { categoryIds: ['soldadura'] },
    'Protección contra cortes': null,
    Mangas: null,
    Algodón: null,
    Guantes: null,
    'Lentes de Seguridad': null,
    'Ropa de lluvia': null,
    'Anti-empañante UV-AF': null,
    'Recubierto de uso general': null,
    Químico: null,
    Mecánico: null,
    Goggles: null,
    Cuero: null,
    Desechable: null,
    'Protectores faciales': null,
    'Chalecos de seguridad': null,
    FR: null,
    Limpieza: null,
    Mandiles: null,
    'MAX 36': null,
    Impacto: null,
    'Cuello y cabeza': null,
    'MAX 3': null,
    'Camisas de seguridad': null,
  },
  // Los productos cuya página no tiene categorías: los guantes y las mangas van a manos; el mandil y el traje para
  // lluvia, a ropa; la visera de repuesto, a ojos y cara.
  productCategoryIds: {
    9672: ['manos'], 6008: ['manos'], 9740: ['manos'], 9018: ['manos'], MG9648: ['manos'], '5319EM': ['manos'], 9372: ['manos'],
    9665: ['manos'], 6414: ['manos'], 6840: ['manos'], 9662: ['manos'], 9666: ['manos'], SX9379TL: ['manos'], 97951: ['manos'], '6528S': ['manos'],
    '385R5': ['ropa'], 2303: ['ropa'],
    494700: ['ojos-y-cara'],
  },
  // La ropa para soldar va también a soldadura, como lo dice su título («Ropa para Soldadura», «Equipo de soldadura»), y
  // los guantes para soldador («Guantes para Soldador»). Las mangas van a manos, como en todas las marcas (las piezas de
  // su título dicen que son mangas), también la de mezclilla que la tienda lista en la vestimenta; las de soldar, a manos
  // y a soldadura.
  productCategories: {
    39030: ['ropa', 'soldadura'], 39100: ['ropa', 'soldadura'], 39120: ['ropa', 'soldadura'], 39136: ['ropa', 'soldadura'], 39418: ['ropa', 'soldadura'],
    432016: ['manos', 'soldadura'], 39423: ['manos', 'soldadura'], 39818: ['manos'],
  },
  // La foto principal de ST1 mide 386 px: la primera de su galería en alta resolución (ST110AF, un modelo de la serie),
  // bajada aparte el 21 de diciembre de 2026. La de SX9507LAC era la de otro guante (SX9507HG, todo tejido); su página ya
  // muestra la suya, con la palma de carnaza, bajada aparte el 24 de diciembre de 2026.
  mainPhotos: [
    { url: 'https://www.mcrsafety.com.mx/sx9507lac', file: 'fotos-agregadas/mcr-safety-sx9507lac.jpg', photoUrl: 'https://cdn11.bigcommerce.com/s-pftsnrj638/images/stencil/original/products/14908/68986/sx9507lac__52305.1796841360.jpg', reason: 'La foto bajada es la de otro guante (SX9507HG); es la que su propia página muestra ahora, con la palma de carnaza.' },
    { url: 'https://www.mcrsafety.com.mx/st1', file: 'fotos-agregadas/mcr-safety-st1.jpg', photoUrl: 'https://cdn11.bigcommerce.com/s-pftsnrj638/images/stencil/original/products/12228/68438/mcr-ST110AF_1-xhires__46708.1776451213.jpg', reason: 'Su foto principal mide 386 px; es la primera de su galería, del modelo ST110AF de la serie.' },
  ],
  acknowledged: [
    { check: 'tablas-que-no-cuadran', max: 128, reason: 'Revisado: cada par señalado es una fila «Features» cuyo valor es una etiqueta que también es el nombre de otra fila («TAA Compliant», «Z87+»…); la tabla no está corrida, y esas filas en inglés no se publican.' },
    { check: 'misma-foto', products: ['SX9507HG', 'SX9507SH', 'SX9507LAC', 'SX9507MHC'], reason: 'Revisado: son guantes de la misma familia de tejido que la tienda muestra con la foto de la familia; los productos son distintos.' },
    { check: 'texto-de-relleno', max: 22, reason: 'Revisado: son opciones «N/A» de los selectores de la página; ningún «N/A» queda como variante: los 22 productos tienen dos selectores o más, y sus opciones no son variantes.' },
    { check: 'codigo-principal-repetido', products: ['GK-31W', 'GK-15GT'], reason: 'Las páginas «GK-31W+» y «GK-15GT+» son otros productos con el SKU de su par; la configuración da su código por su dirección.' },
  ],
};

const SENTENCE_END = /[.!?]["'”’»)\]]*$/u;
const PROSE_START = /^[\p{Lu}\p{N}¿¡"“«(]/u;

/** Las piezas del título después del código: sin el código y su separador, o sin la primera pieza entera. */
function titleParts(title, code) {
  const after = code ? /^(?:\s+(?:-\s*)?|-\s+)/u.exec(title.slice(code.length)) : null;
  if (code && title.startsWith(code) && after) return title.slice(code.length + after[0].length).split(SEPARATOR).map(part => part.trim()).filter(Boolean);
  return title.split(SEPARATOR).slice(1).map(part => part.trim()).filter(Boolean);
}

/**
 * El nombre y las características salen de las piezas del título; la descripción, del primer párrafo de prosa. Una
 * página de las líneas hechas en México queda fuera por decisión de quien dirige el proyecto.
 */
export function reader(row) {
  const description = (Array.isArray(row.description) ? row.description : []).filter(text => typeof text === 'string');
  if (description.some(text => readText(text).text === MEXICAN_LINES_HEADING)) row.outByDecision = MEXICAN_LINES_DECISION;
  const title = readText(row.title).text;
  const code = readText((Array.isArray(row.codes) ? row.codes : []).find(entry => entry?.label === 'SKU')?.value).text;
  const [name = '', ...rest] = titleParts(title, code);
  row.name = name.replace(/(?<!\.)\.$/u, '');
  // Cada pieza es una característica entera: una línea vacía entre dos corta, y nunca se unen.
  row.features = rest.flatMap((part, i) => (i ? ['', part] : [part]));
  const pieces = new Set(title.split(SEPARATOR).map(part => part.trim()));
  const prose = description.find(text => {
    const clean = readText(text).text;
    return PROSE_START.test(clean) && SENTENCE_END.test(clean) && [...clean].length > 80 && !pieces.has(clean);
  });
  row.description = prose === undefined ? [] : [prose];
  return row;
}
