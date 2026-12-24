// Derma Care: lo que publica su tienda y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// El código es el «SKU» y el nombre es el título, seguido del código cuando no lo lleva. La descripción son las frases
// del principio del primer párrafo de la descripción, nunca del resumen: la tienda lo corta con «…» a media frase. No
// publica características. La única fila de la tabla es «Talla», en cuatro productos que no tienen variantes: una sola
// talla no dice las tallas del producto, y la fila se quita siempre. Las variantes son las tallas, con sus códigos. El
// documento es la ficha técnica, que la tienda publica con la etiqueta de un botón («Ver ficha técnica»): la
// configuración le da su etiqueta. Cada producto tiene una sola categoría de la tienda, y la tabla las lleva a las del
// sitio.
//
// Un título con dos palabras pegadas (44-114) no se publica ni se corrige: el nombre es lo que la descripción de su propia
// página dice que es (`nouns`), seguido del código. La frase de una descripción que contradice el título y la foto se
// deja fuera por su huella (`brokenTexts`), y una foto que no muestra el producto, con `withoutPhoto`. No necesita lector.
export const settings = {
  approvedOn: '2026-11-23',
  modelLabels: ['SKU'],
  // Sus descripciones presentan el código con «modelo»: una que presenta otro es la de otro producto.
  modelWords: ['modelo'],
  nameFrom: 'title',
  // El título de 44-114 trae dos palabras pegadas; su descripción empieza «El guante negro con revestimiento de PVC…».
  nouns: { '44-114': 'Guante negro con revestimiento de PVC' },
  brokenTexts: [
    { sha256: '1bd946d7c7f4b5023fd84300b9c82cf53f72008337b41a5127e43d3bdb5547e3', products: ['BS'], reason: 'La frase da un color que contradice el título del producto y su foto.' },
  ],
  // La única foto de su página es un cartel de lavado y mantenimiento: no muestra la manga.
  withoutPhoto: [{ model: '50-614-D', reason: 'La foto de su página es un cartel de instrucciones de lavado, no el producto, y su página no publica otra.' }],
  descriptionFrom: 'description',
  dropSpecs: ['Talla'],
  documentLabels: { one: 'Ficha técnica del fabricante (PDF)', several: 'Ficha técnica del fabricante: {nombre} (PDF)' },
  categories: {
    'Lentes de Protección': { categoryIds: ['ojos-y-cara'] },
    Goggles: { categoryIds: ['ojos-y-cara'] },
    'Micas y cabezales': { categoryIds: ['ojos-y-cara'] },
    'Guantes Recubiertos': { categoryIds: ['manos'] },
    'Guantes de Cuero': { categoryIds: ['manos'] },
    'Guantes Anticorte': { categoryIds: ['manos'] },
    'Guantes Textiles': { categoryIds: ['manos'] },
    'Guantes Resistentes a Químicos': { categoryIds: ['manos'] },
    'Guantes Desechables': { categoryIds: ['manos'] },
    'Señales de Seguridad': { categoryIds: ['vial-y-senalizacion'] },
    'Cintas de Seguridad': { categoryIds: ['vial-y-senalizacion'] },
    'Señalética Industrial': { categoryIds: ['vial-y-senalizacion'] },
    'Cofias y Mandiles': { categoryIds: ['ropa'] },
    'Chalecos de Seguridad': { categoryIds: ['ropa'] },
    'Impermeables y Mandiles': { categoryIds: ['ropa'] },
    Mezclilla: { categoryIds: ['ropa'] },
    'Ergonómicos': { categoryIds: ['ropa'] },
    'Overoles de Trabajo': { categoryIds: ['ropa'] },
    'Cascos de Seguridad': { categoryIds: ['cabeza'] },
    'Zapatos Industriales': { categoryIds: ['calzado'] },
    'Arnés de Seguridad': { categoryIds: ['alturas'] },
    'Absorbedor de Impacto': { categoryIds: ['alturas'] },
    'Línea de Vida': { categoryIds: ['alturas'] },
    'Punto Fijo': { categoryIds: ['alturas'] },
    Mascarillas: { categoryIds: ['respiratoria'] },
    'Máscaras para soldar': { categoryIds: ['soldadura'] },
    'Orejeras Auditivas': { categoryIds: ['auditiva'] },
    'Tapones Auditivos': { categoryIds: ['auditiva'] },
    // Un solo producto: una lámpara ámbar que se monta en un tambo vial.
    'Lámparas': { categoryIds: ['vial-y-senalizacion'] },
  },
  // Unos productos van en otras categorías que las de su tabla: la polaina es ropa («Polaina de Carnaza»), y lo que su
  // página dice para soldar va también a soldadura («para soldadura», «ideales para soldadores», «guante de soldador»,
  // «trabajos de soldadura», «procesos de corte y soldadura»). Un guante va también a soldadura cuando su propia página
  // nombra la soldadura como un uso, como en Safe-Fit y en MR Seguridad: los argoneros, los King Cobra, los de operador,
  // los de carnaza y los grisli, que la suya recomienda para «trabajos de corte, soldadura…». Las mangas van a manos,
  // como en todas las marcas (su título dice que son una manga), aunque la tienda las liste entre los impermeables, las
  // cofias o la mezclilla.
  productCategories: {
    ...Object.fromEntries(['93-400', '93-414', '93-780', '93-781', '93-790', '93-880', '93-881', '93-890', '93-891', '99-500', '99-602', '99-814R', '99-818',
      '99-890'].map(code => [code, ['manos', 'soldadura']])),
    '93-106': ['ropa'], '93-850': ['manos', 'soldadura'], '99-814': ['manos', 'soldadura'], '99-820': ['manos', 'soldadura'], '93-791': ['manos', 'soldadura'],
    '93-101': ['ropa', 'soldadura'], 'ME-6000': ['ropa', 'soldadura'], 'ME-9710': ['ropa', 'soldadura'],
    'I-1850': ['manos'], 'I-1860': ['manos'], 'LK-MT850': ['manos'], 'ME-1850': ['manos'],
  },
  acknowledged: [
    { check: 'resumen-cortado', max: 249, reason: 'La tienda corta el resumen con «…»; la descripción sale del primer párrafo de la descripción y el resumen no se usa.' },
    { check: 'misma-foto', max: 12, reason: 'Revisado: cada par es un lente y su versión antiempañante, que la tienda muestra con la misma foto; el par de guantes de látex ya está escrito a mano y no se importa.' },
    { check: 'caracteres-rotos', max: 5, reason: 'Cinco títulos con letras acentuadas rotas por la tienda: la reparación general los repara y el informe los lista antes y después.' },
    { check: 'texto-de-relleno', max: 1, reason: 'Una descripción es un texto de relleno de menos de tres palabras: no es una descripción y el producto va sin ella.' },
    { check: 'etiquetas-como-identificador', max: 1, reason: 'Revisado: es una talla que la tienda escribe en minúscula, no un identificador interno.' },
    { check: 'variantes-sin-parecido', max: 1, reason: 'Revisado: los códigos de las variantes son el del producto seguido de la talla, sin guion entre los dos.' },
  ],
};
