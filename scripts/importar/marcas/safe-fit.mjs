// Safe-Fit: lo que publica su sitio y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// El sitio no etiqueta ningún código: el código es el título de la pestaña del navegador, que la descarga guarda con la
// etiqueta «Título de la página» («SF-1800», «BH111», «ACN95»). Cuando el encabezado de la página es solo el código, el
// nombre es lo que su página (o una página de su misma categoría del sitio) dice que es el producto, seguido del código
// («Guante SF-1800»), como en Golden Eagle; cuando el encabezado ya lleva un nombre («TORRENT® BH111», «Torq Chem X™
// SKG00093H»), el nombre es el encabezado como se publica y, antes, lo que su página (o una de su misma categoría) dice que
// es, porque una línea o un modelo no lo dicen («Lentes TORRENT BH111», «Guante Torq Chem X SKG00093H»), como en MCR
// Safety y en MSA. Los lentes son de la línea Bullhead Safety, que sus páginas
// nombran; la marca de la ficha es Safe-Fit.
//
// Cada producto está en la categoría del sitio cuya página lo enlaza. Las de guantes y las mangas van a manos (las mangas,
// como en todas las marcas); los lentes, a ojos y cara; los respiradores, a respiratoria. «DESECHABLES» y «ropa
// seguridad» no deciden: cada producto va a donde dicen sus propias palabras (los guantes y las mangas a manos, los
// overoles, los cubrezapatos, los chalecos y la chamarra a ropa, como en las demás marcas, y las gorras antigolpes a
// cabeza). Las páginas que ninguna categoría enlaza van también a donde dicen sus palabras. Un guante va también a
// soldadura cuando su propia página nombra la soldadura como un uso: es un guante de soldador o de soldadura TIG, o sus
// recomendaciones de uso dicen «Soldadura», «Soldadura MIG/TIG» o «Áreas de soldadura», como los guantes argoneros de MR
// Seguridad, que su página recomienda para soldadura. Una manga cuya página nombra la soldadura como un uso va también a
// soldadura, como las mangas para soldar de Derma Care y de MCR Safety; un respirador que la cuenta entre sus
// aplicaciones se queda en respiratoria, como los de MSA.
//
// El sitio publica algunas páginas dos o más veces, con otra dirección («-1», «-2», o el título de la pestaña «(Copy)»):
// la página sin sufijo da la ficha y cada copia se deja fuera. La excepción es BH2253AF: su página sin sufijo no la enlaza
// ninguna categoría y enlaza la ficha técnica de BH2253AFE, así que la ficha sale de «bh2253af-1», la que enlaza la
// categoría de los lentes, con su propia ficha técnica. Tres páginas con sufijo son de otro producto, cuya página sin
// sufijo no existe («sf1701mfg-1» es SF-1702XFT, «sft601r-1» es SF-T602 y «l100-copy» es N900): esas dan su ficha.
//
// La descripción es el párrafo de «DESCRIPCIÓN» (en los lentes, el primero de los párrafos sin encabezado); las
// características son las viñetas de «CARACTERÍSTICAS»; la tabla son las demás secciones, con su encabezado como nombre.
// Las páginas no publican tallas ni colores: no hay variantes. El documento es la ficha técnica en PDF, con la etiqueta
// de la configuración. Las líneas que la página trae con dos palabras pegadas («fibrade» por «fibra de») o con una
// palabra a la que le faltan sus primeras letras se dejan fuera por su huella (`brokenTexts`), como en MR Seguridad, sin copiarlas aquí: el importador no las corrige. No necesita
// lector.

/** El sitio del fabricante. */
const SITE = 'https://www.safe-fit.com/';
/** Las copias de una página, por su dirección, con la dirección de la página que da la ficha. */
const COPIES = {
  bh2253af: 'bh2253af-1', 'bh2253afe-1': 'bh2253afe', 'bh2251afe-1': 'bh2251afe', 'bh2256-1': 'bh2256', 'bh2256-2': 'bh2256',
  '600fc-1': '600fc', 'skg00093h-2': 'skg00093h', 'skg00093h-3': 'skg00093h', 'skg00093h-4': 'skg00093h',
};
/** Los guantes cuyo encabezado es solo el código, en las categorías de guantes y en «DESECHABLES». */
const GLOVES = [
  'SF-1800', 'SF-1340', 'SF-1802', 'SF-1804MFF', 'SF-1506', 'SF-1501', 'SF-1504', 'SF-1801', 'SF-1350E', 'CR18NFT', 'SF-1339', 'CR611MF', 'CR588MFY',
  'PUG611', 'SF-504', 'SF-503', 'PUG111', 'SF-1338', 'SF-1502', 'SF-1350EF', 'SF-FT03', 'SF-1702XFT', 'SF-1700MF', '300P', 'SF-2400', '508XFT', '802',
  'SF-1701MFG', 'SFT601R', 'SF-1400', 'PUG10', 'CR492', 'PUG9', 'SFT601', 'SFL603', 'SF-1700NFT', 'SF-1402', 'SFT602', 'SFT700', '801', '515F', '300',
  'PUG655', '600FC', 'CR919', 'PUG88', 'PUG-618', 'PUG-718', 'CR799XFT', 'SFL900', 'S72G', 'S98G', 'CIA388XFT', 'CIA417V', 'CIA617V', 'CIA609MF',
  'CIA995MFV', 'CIA4005', '515', '8660', 'cr292', '50MTC', '1200', '1200KB', '1200KB-16', '2300dp', '3200', '3200b', '3200g', 'cia3800', 'cia7700',
  'cr3900', 'sfl641', '400FC', '500MF', '500NFT', '500NFTD', '530MFG', '530NFTD', '550XFT', '590', '617', 'HR8500', 'hr9000', 'PUG12', 'PUG13',
  'PUG14TS', 'PUG17', 'CR344', 'CR399', 'CR509', 'CR588MF', 'CR600MF', 'CR711', 'CR788', 'CR835RD', 'CR898MF', 'CR921', 'CR999', 'CR999MFF', 'KS300LF',
  'PUG016', 'PUG511', 'PUG788', 'PUG919', 'PUG921', 'TAK515', '611NFT', 'CR186MF', 'CIA292', '360R', 'CIA921NFT', 'CIA951NFT', 'CR18NFTR', 'PUG118',
  'SFL603C', 'CR111', 'CR488', '660E', '244', '522', '9918R', '9932R', 'CR608MF', 'L100', '2360', '2000DP', '300INT', 'CIA186MF', 'SFL651', 'PUG-228',
  'PUG-258', 'CR258NFT', 'SFT400', 'S55', 'S55D1', 'S55G',
];
/** Los guantes desechables, de la categoría «DESECHABLES». */
const DISPOSABLE_GLOVES = ['705PF', '905PF', '705PFE', '705BPF', '1005PF', '305PF', '505PF', '405PF', '705BPFE', '705VPF', '805PF', '904PF', '1265PF', 'TEAL'];
/** Los guantes de una página que ninguna categoría enlaza y que solo dice «Guantes»: el sustantivo es el de su página. */
const GLOVES_PLURAL = ['4195NB2', 'N900', 'S55D2'];
/** Las mangas cuyo encabezado es solo el código (o dos códigos: «SF-T100 Y T200»). */
const SLEEVES = ['SFT100Y200', 'SFP100', 'S418', 'S422V', 'S6518T', 'TAK18ADJSL', 'TAK18SLT', 'TKHV14SL', 'TKHV18SL', 'S6818VT', 'NWSL63'];
/** Los chalecos de «ropa seguridad». */
const VESTS = ['GLO-004', 'GLO-067B', 'GLO-003', 'GLO-0035', 'GLO-0045', 'GLO-067', 'GLO-067K'];
/** Los overoles desechables. */
const COVERALLS = ['NWCOV63', 'SFSMS650COV'];
/** Las gorras antigolpes de «ropa seguridad»: protegen la cabeza de golpes menores. */
const BUMP_CAPS = ['HHH1B', 'HHH1K'];
/** Los respiradores cuyo encabezado es solo el código. */
const RESPIRATORS = ['ACN95', 'AFN95', 'S3V', '3030V'];
/** Las páginas que ninguna categoría enlaza: guantes y lentes, por lo que dicen sus palabras. */
const UNLINKED_GLOVES = ['SFT400', '4195NB2', 'N900', 'S55', 'S55D1', 'S55D2', 'S55G'];
const UNLINKED_LENSES = ['BH133AF'];
/**
 * Los guantes cuya página nombra la soldadura como un uso: los de soldador o de soldadura TIG (50MTC, 1200, 1200KB,
 * 1200KB-16, SKG00117J) y los que la recomiendan («Soldadura» en sus recomendaciones de uso: sfl641; «Áreas de
 * soldadura»: SFT601, SFT601R, SFT602 y SFT700).
 */
const WELDING_GLOVES = ['50MTC', '1200', '1200KB', '1200KB-16', 'SKG00117J', 'sfl641', 'SFT601', 'SFT601R', 'SFT602', 'SFT700'];
/** Las mangas cuya página nombra la soldadura como un uso («Áreas de soldadura y fundición» en sus recomendaciones). */
const WELDING_SLEEVES = ['SFT100Y200'];
/** Los lentes: su encabezado es el nombre de la línea y el código («TORRENT® BH111»). */
const LENSES = [
  'BH111', 'BH111AF', 'BH125', 'BH133', 'BH133AF', 'BH136', 'BH181AF', 'BH191AF', 'BH2251AF', 'BH2251AFE', 'BH2253AF', 'BH2253AFE', 'BH2254AF', 'BH2256',
  'BH233', 'BH2811', 'BH2811AF', 'BH2833', 'BH291', 'BH3061PFT', 'BH3131', 'BH361', 'BH466', 'BH511', 'BH511AF', 'BH516', 'BH861AF', 'BH863AF', 'BH866AF',
];
/** Los guantes cuyo encabezado es el nombre de la línea y el código («Torq Chem X™ SKG00093H»). */
const NAMED_GLOVES = ['SKG00083F', 'SKG00093H', 'SKG00099A', 'SKG00100A', 'SKG00101E', 'SKG00117J', 'SKG00121G', 'TQ4005', 'TQ592'];
/** El motivo de una línea que la página publica con palabras pegadas. */
const GLUED = 'La descripción trae una palabra cortada y pegada a la siguiente.';

const each = (codes, value) => Object.fromEntries(codes.map(code => [code, value]));

export const settings = {
  approvedOn: '2026-12-17',
  modelLabels: ['Título de la página'],
  // Un encabezado que escribe el código junto («TORRENT® BH111AF») y la pestaña separado («BH111 AF»): el código es el
  // del encabezado, para que el nombre no lo repita.
  modelByUrl: { [`${SITE}bh111-af`]: 'BH111AF' },
  nameFrom: 'title',
  nouns: {
    ...each(GLOVES, 'Guante'), ...each(DISPOSABLE_GLOVES, 'Guante'), ...each(GLOVES_PLURAL, 'Guantes'), ...each(SLEEVES, 'Manga'),
    ...each(VESTS, 'Chaleco'), 'GLO-EB4': 'Chamarra', ...each(COVERALLS, 'Overol'), NWSC63: 'Cubierta para zapatos', ...each(BUMP_CAPS, 'Gorra'),
    ...each(RESPIRATORS, 'Respirador'),
  },
  nounsBeforeName: { ...each(LENSES, 'Lentes'), ...each(NAMED_GLOVES, 'Guante') },
  categories: {
    'PROTECCION A CORTE': { categoryIds: ['manos'] },
    'USOS GENERALES': { categoryIds: ['manos'] },
    'GUANTES DE PIEL': { categoryIds: ['manos'] },
    IMPACTO: { categoryIds: ['manos'] },
    'RESISTENCIA A QUIMICOS': { categoryIds: ['manos'] },
    'RESISTENCIA A TEMPERATURA': { categoryIds: ['manos'] },
    SKYTEC: { categoryIds: ['manos'] },
    RECICLADOS: { categoryIds: ['manos'] },
    ALGODON: { categoryIds: ['manos'] },
    MANGAS: { categoryIds: ['manos'] },
    LENTES: { categoryIds: ['ojos-y-cara'] },
    RESPIRADORES: { categoryIds: ['respiratoria'] },
    DESECHABLES: null,
    'ropa seguridad': null,
  },
  // Lo que deciden las palabras de cada producto de «DESECHABLES» y de «ropa seguridad».
  productCategories: {
    ...each(DISPOSABLE_GLOVES, ['manos']), NWSL63: ['manos'], ...each(COVERALLS, ['ropa']), NWSC63: ['ropa'],
    ...each(VESTS, ['ropa']), 'GLO-EB4': ['ropa'], ...each(BUMP_CAPS, ['cabeza']), ...each(WELDING_GLOVES, ['manos', 'soldadura']),
    ...each(WELDING_SLEEVES, ['manos', 'soldadura']),
  },
  productCategoryIds: { ...each(UNLINKED_GLOVES, ['manos']), ...each(UNLINKED_LENSES, ['ojos-y-cara']) },
  skip: Object.entries(COPIES).map(([copy, page]) => ({ url: `${SITE}${copy}`, reason: `la misma página del fabricante con otra dirección (${SITE}${page})` })),
  hold: [
    ...['AMF3CV', 'AMF3V'].map(model => ({ model, reason: 'Ninguna categoría del sitio enlaza su página y su página no dice qué es el producto (sus palabras son de un respirador, pero no lo nombran): el nombre sería solo el código.' })),
    { model: 'GLO-EB1', reason: 'Sus características son las de otro producto de la marca (las mismas líneas que la chamarra GLO-EB4) y su página no dice qué prenda es: no se publica mientras el fabricante no lo corrija.' },
    ...['GLO-CT2', 'GLO-CT33', 'GLO-CT44'].map(model => ({ model, reason: 'Una toalla refrescante: sus palabras no la ponen en ninguna de las diez categorías del sitio (no es una prenda); lo decide quien dirige el proyecto.' })),
  ],
  // Las descripciones que la página publica con palabras pegadas: se dejan fuera enteras, por la huella de la línea.
  brokenTexts: [
    { sha256: 'af8cc8be2f575e1fc98f9c076588089d0c7ea796bdb07bd4635c6ab36c0f3af9', products: ['CIA609MF'], reason: 'La descripción trae cuatro palabras cortadas y pegadas a la siguiente.' },
    { sha256: 'db4fba0a4059f1494743d8cb83b5451afe693fe6ab749ce99ea2b01759ef689c', products: ['BH2251AF', 'BH2253AF', 'BH2254AF'], reason: GLUED },
    { sha256: 'aaef441d9eb8116081ac62b48a223df9f300e290b4231142738a34f1b62682c1', products: ['BH2833'], reason: GLUED },
    { sha256: '34100c0ed487501d18c21b2dc08b47aba4cb9c3f220671c270273c6178aa0523', products: ['NWSL63'], reason: 'La descripción trae una palabra pegada a la siguiente por un punto, sin espacio.' },
    { sha256: '781ada10d599ac2c078446442ae4a707961d1bd83800eacf47001012a579d9d9', products: ['CIA921NFT'], reason: 'La característica trae una palabra cortada: le faltan sus primeras letras.' },
    { sha256: '67d162930f7abbf62f096dd2ffccbcd1ff35290306f1ea40cc2e183dff0c87cf', products: ['360R'], reason: 'La característica trae una palabra cortada: le faltan sus primeras letras.' },
  ],
  documentLabels: { one: 'Ficha técnica del fabricante (PDF)', several: 'Ficha técnica del fabricante: {nombre} (PDF)' },
  acknowledged: [
    { check: 'codigo-principal-repetido', products: ['BH2253AF', 'BH2253AFE', 'BH2251AFE', '600FC', 'BH2256 (Copy)', 'SKG00093H (Copy)'], reason: 'Revisado: son copias de una misma página que el sitio publica con otra dirección; la configuración deja fuera cada copia (skip) y la ficha sale de una sola página.' },
    { check: 'paginas-sin-200', products: [`${SITE}pug313`], reason: 'Revisado: una categoría del sitio enlaza esa dirección y responde 404; no hay página del producto que leer.' },
    { check: 'misma-foto', max: 25, reason: 'Revisado: los lentes y su versión antiempañante, unos guantes de la misma familia en otro peso o largo, y las copias de una página, que el sitio muestra con la misma foto; cada ficha lleva su propio archivo.' },
    { check: 'mismo-documento', products: ['SKG00093H (Copy)'], reason: 'Revisado: son las tres copias de la página de SKG00093H, que se dejan fuera; la ficha sale de la página sin sufijo.' },
  ],
};
