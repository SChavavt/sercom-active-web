// JYRSA: lo que publica su tienda y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// Cada página tiene la misma forma, y la descarga conservó sus saltos de línea. El resumen son dos líneas, la primera en
// español y la segunda en inglés. La descripción son líneas: «Función:», las líneas de la función, «Características:»,
// las de las características y «Descarga las fichas técnicas aquí:» con los nombres de las fichas; features son las
// líneas de las características.
//
// El código es el título (el encabezado de la página es el código). El «SKU» de la tienda no se usa: en algunos
// productos es distinto del título, y el informe los lista todos. El nombre es la primera línea del resumen sin su
// punto final, seguida del código; la segunda línea, en inglés, nunca se usa. La descripción son las líneas entre
// «Función:» y el encabezado siguiente (una línea que termina en «:» y no niega), un solo párrafo que la página parte;
// de ellas, las frases del principio. En una lista de características con viñetas, una línea sin viñeta sigue el
// elemento de la anterior. Una fila de la tabla cuyo valor empieza con «Elige una opción» es el texto de un control del
// formulario, no un valor. Los documentos son fichas técnicas con la etiqueta de la configuración. Un guante que la
// tienda lista también entre las prendas va solo en manos.
import { isHeading, textLines } from '../texto.mjs';

export const settings = {
  approvedOn: '2026-11-23',
  titleIsModel: true,
  titleCodeLabel: 'SKU',
  descriptionFrom: 'description',
  descriptionLines: true,
  bulletItems: true,
  dropSpecValuesStartingWith: ['Elige una opción'],
  // Una característica de cinco chamarras y un overol con una letra pegada a la palabra siguiente: se deja fuera por su huella, sin copiarla.
  brokenTexts: [
    { sha256: 'e386ee051ce597ee48bfe40bcb1624c4fd920b044db4d74b38cd8c754aeb1a59', products: ['ECO-112SC', 'ECO-401', 'ECO-405', 'ECO-408', 'ECO-40CRT', 'ECO-50CRT'], reason: 'La característica trae una letra pegada a la palabra siguiente.' },
  ],
  documentLabels: { one: 'Ficha técnica del fabricante (PDF)', several: 'Ficha técnica del fabricante: {nombre} (PDF)' },
  categories: {
    'Protección contra caídas': { categoryIds: ['alturas'] },
    'Prendas de alta visibilidad': { categoryIds: ['ropa'] },
    'Protección contra líquidos': { categoryIds: ['ropa'] },
    'Ergonomía': { categoryIds: ['ropa'] },
    'Prendas de un solo uso': { categoryIds: ['ropa'] },
    'Prendas antiestáticas': { categoryIds: ['ropa'] },
    'Prendas termoaislantes': { categoryIds: ['ropa'] },
    'Prendas aluminizadas': { categoryIds: ['ropa'] },
    'Prendas resistentes al corte': { categoryIds: ['ropa'] },
    'Prendas inherentemente ignífugas': { categoryIds: ['ropa'] },
    'Prendas de resistencia química': { categoryIds: ['ropa'] },
    'Protección especializada': { categoryIds: ['ropa'] },
    'Protección para la cabeza': { categoryIds: ['cabeza'] },
    'Control vial y construcción': { categoryIds: ['vial-y-senalizacion'] },
    'Protección auditiva': { categoryIds: ['auditiva'] },
    'Protección visual': { categoryIds: ['ojos-y-cara'] },
    'Protección respiratoria': { categoryIds: ['respiratoria'] },
    'Protección para manos': { categoryIds: ['manos'], alone: true },
    Accesorios: null,
  },
  // Unos productos van en otras categorías que las de su tabla: las botas, a calzado («Botas resistentes a temperaturas
  // abatidas»), y lo que su página dice para soldar, también a soldadura («para soldador», «ideal para trabajos en
  // soldadura»). Las mangas van a manos, como en todas las marcas (la primera línea del resumen de cada una dice que es
  // una manga), aunque la tienda las liste entre las prendas o la protección contra líquidos.
  productCategories: {
    'JYR-600ANHV': ['calzado'], 'SS-10A-K': ['alturas', 'soldadura'], 'WW-1100S6': ['ojos-y-cara', 'soldadura'],
    'JYR-CAM100': ['ropa', 'soldadura'], 'JYR-PAN100': ['ropa', 'soldadura'],
    'AC-MGN518IN': ['manos'], 'AL-1300': ['manos'], 'AL-1301E': ['manos'], 'DD-1058': ['manos'], 'DD-1058BIO': ['manos'], 'JYR-1057': ['manos'],
  },
  acknowledged: [
    { check: 'codigo-distinto-del-titulo', max: 20, reason: 'Revisado: el código es el título de la página y el SKU de la tienda no se usa; el informe lista cada uno.' },
    { check: 'sin-codigo', max: 3, reason: 'Tres páginas no publican SKU: su código es el título, como en todas las de la marca.' },
    { check: 'control-de-formulario', max: 161, reason: 'Las filas cuyo valor empieza con «Elige una opción» se dejan fuera (dropSpecValuesStartingWith): son el atributo que dicen las variantes.' },
    { check: 'etiquetas-como-identificador', max: 8, reason: 'Revisado: son longitudes y un color escritos en minúscula, sin espacio («cm», «ft», «mts»), no identificadores internos.' },
    { check: 'variantes-de-otro-producto', max: 2, reason: 'Revisado: los códigos de las variantes son el código de la familia, el color y el sufijo del producto; son de este producto, no del de la familia.' },
  ],
};

/** El encabezado donde empieza la función del producto. */
const FUNCTION_HEADING = 'Función:';

/**
 * El nombre: la primera línea del resumen, sin su punto final. La descripción: las líneas de la sección «Función:»,
 * como un solo párrafo (con sus saltos de línea, que la descripción lee como lee el resumen).
 */
export function reader(row) {
  const [first = ''] = typeof row.summary === 'string' ? row.summary.split(/\r\n|\r|\n/) : [];
  row.name = first.trimEnd().replace(/(?<!\.)\.$/u, '');
  const lines = (Array.isArray(row.description) ? row.description : []).filter(line => typeof line === 'string');
  const clean = lines.map(line => textLines(line).join(' '));
  const start = clean.indexOf(FUNCTION_HEADING);
  let end = start + 1;
  while (start !== -1 && end < lines.length && !isHeading(clean[end])) end += 1;
  const section = start === -1 ? [] : lines.slice(start + 1, end);
  row.description = section.length ? [section.join('\n')] : [];
  return row;
}
