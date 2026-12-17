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
// «LIMITACIONES DE USO», y la fila «Clasificación» con el nombre de la línea) se retienen: el registro de investigación
// pide revisar en el catálogo de esta marca la exclusión de la empresa que el proyecto excluye, y esas líneas pueden ser
// suyas. Alguien tiene que decidir antes de publicarlas.
import { readText } from '../texto.mjs';

/** El separador de las piezas del título. */
const SEPARATOR = ' - ';
/** El encabezado de la plantilla de las líneas hechas en México. */
const MEXICAN_LINES_HEADING = 'BENEFICIOS';
const MEXICAN_LINES_REASON = 'la página es de las líneas hechas en México (la plantilla con «BENEFICIOS», «OPERACIÓN» y «LIMITACIONES DE USO» y la fila «Clasificación»): el registro de investigación pide revisar en este catálogo la exclusión de la empresa que el proyecto excluye, y alguien tiene que decidir si estas líneas son suyas antes de publicarlas';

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
  // que el producto es, como lo dice su título.
  nouns: { 22: 'Goggles de Seguridad' },
  descriptionFrom: 'description',
  oneSelector: true,
  // Los nombres de fila en español. «Clasificación» no entra: su valor es el nombre de una línea de producto, no una
  // especificación.
  specNames: ['Textura primaria', 'Destreza', 'Condición de Temperatura', 'Exposición líquida', 'Cantidad por Caja', 'Hecho en México',
    'Condiciones de Uso', 'Disponible con TCR', 'Nivel de Resistencia al Corte'],
  normSpecs: ['Certificación NOM'],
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
 * página de las líneas hechas en México se deja fuera.
 */
export function reader(row) {
  const description = (Array.isArray(row.description) ? row.description : []).filter(text => typeof text === 'string');
  if (description.some(text => readText(text).text === MEXICAN_LINES_HEADING)) row.leftOut = MEXICAN_LINES_REASON;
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
