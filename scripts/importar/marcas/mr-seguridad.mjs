// MR Seguridad: lo que publica su tienda y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// El código es el SKU, y el nombre es el título seguido del SKU cuando el título no lo lleva. La tabla repite como filas
// los atributos de las variantes (Color, Talla…): una fila así se quita solo cuando las variantes escritas del producto
// la llevan, y el texto del selector de la tienda («Elige una opción…») no es un valor. Seis productos no son de
// ninguna de las diez categorías del sitio (un detector de humo, tres absorbentes industriales, dos bebidas de
// hidratación). Unos productos van en otras categorías que las de su tabla (`productCategories`): la careta para
// soldador en soldadura, las micas de reemplazo solo en ojos y cara, el juego de protector facial con cabezal también en
// ojos y cara, y la visera y el cubrenuca para casco también en cabeza. Se retienen (`hold`): uno cuyas variantes
// llevan los códigos de otro producto de la tienda, uno cuya página dice que todavía no está listo para publicarse, y
// los que la tienda publica con el nombre cortado (una palabra a medias o abreviada), que el importador no completa y
// ningún texto entero de su página da completo. Dos líneas que la página trae rotas (una palabra cortada y pegada a la
// de al lado; una cifra que no puede ser) se dejan fuera por su huella (`brokenTexts`), sin copiarlas aquí. No necesita
// lector.

/** El motivo de los productos cuyo nombre la tienda publica cortado. */
const CUT_NAME = 'El nombre en la página del fabricante viene cortado; el importador no lo completa, y ningún texto entero de su página lo da completo.';

export const settings = {
  approvedOn: '2026-11-23',
  modelLabels: ['SKU'],
  categories: {
    'Protección En Alturas': { categoryIds: ['alturas'] },
    Arnes: { categoryIds: ['alturas'] },
    'Línea de Vida': { categoryIds: ['alturas'] },
    'Auto Retractil': { categoryIds: ['alturas'] },
    Anclaje: { categoryIds: ['alturas'] },
    'Protección para Manos': { categoryIds: ['manos'] },
    'Anti Corte': { categoryIds: ['manos'] },
    Anticorte: { categoryIds: ['manos'] },
    'Anti-Impacto': { categoryIds: ['manos'] },
    'Con Recubrimiento': { categoryIds: ['manos'] },
    Carnaza: { categoryIds: ['manos'] },
    Piel: { categoryIds: ['manos'] },
    Manga: { categoryIds: ['manos'] },
    'Uso General': { categoryIds: ['manos'] },
    Soldador: { categoryIds: ['manos', 'soldadura'] },
    'Protección Visual': { categoryIds: ['ojos-y-cara'] },
    'Anti Empaño': { categoryIds: ['ojos-y-cara'] },
    Basico: { categoryIds: ['ojos-y-cara'] },
    'Lente Ejecutivo': { categoryIds: ['ojos-y-cara'] },
    'Sujeta Lentes': { categoryIds: ['ojos-y-cara'] },
    'Protección Rostro': { categoryIds: ['ojos-y-cara'] },
    'Protección para Cabeza': { categoryIds: ['cabeza'] },
    'Protección Auditiva': { categoryIds: ['auditiva'] },
    'Protección Respiratoria': { categoryIds: ['respiratoria'] },
    'Protección para Pies': { categoryIds: ['calzado'] },
    'Calzado Industrial': { categoryIds: ['calzado'] },
    'Bota PVC': { categoryIds: ['calzado'] },
    'Botas Industrial De Piel': { categoryIds: ['calzado'] },
    'Ropa De Alta Visibilidad': { categoryIds: ['ropa'] },
    Chalecos: { categoryIds: ['ropa'] },
    Camisas: { categoryIds: ['ropa'] },
    Overoles: { categoryIds: ['ropa'] },
    Pantalones: { categoryIds: ['ropa'] },
    'Para la Cabeza': { categoryIds: ['ropa'] },
    'Ropa Impermeable': { categoryIds: ['ropa'] },
    Impermeable: { categoryIds: ['ropa'] },
    'Protección Corporal': { categoryIds: ['ropa'] },
    Mandiles: { categoryIds: ['ropa'] },
    'Soporte Sacro Lumbar': { categoryIds: ['ropa'] },
    'Señalización Vial': { categoryIds: ['vial-y-senalizacion'] },
    Banderin: { categoryIds: ['vial-y-senalizacion'] },
    Barreras: { categoryIds: ['vial-y-senalizacion'] },
    Barricadas: { categoryIds: ['vial-y-senalizacion'] },
    Conos: { categoryIds: ['vial-y-senalizacion'] },
    Delimitante: { categoryIds: ['vial-y-senalizacion'] },
    Lamparas: null,
    'Señalización': { categoryIds: ['vial-y-senalizacion'] },
    Trafitambo: { categoryIds: ['vial-y-senalizacion'] },
    Accesorios: null,
    Desechable: null,
    Reusable: null,
    'Protección General': null,
    'Absorbentes Industriales': 'out',
    'Contra Incendios': 'out',
    'Hidratación': 'out',
  },
  productCategories: {
    SP1010: ['soldadura', 'ojos-y-cara'],
    'SP1014-CA': ['ojos-y-cara'],
    'SP1014-SA': ['ojos-y-cara'],
    'SP1015-MA': ['ojos-y-cara', 'cabeza'],
    SC1013: ['cabeza', 'ropa'],
    SR1040: ['cabeza', 'ropa'],
    // Los guantes argoneros, que su página recomienda para soldadura, también en soldadura.
    SG1039: ['manos', 'soldadura'],
    SG1040: ['manos', 'soldadura'],
  },
  hold: [
    { model: 'SR1077', reason: 'Sus variantes llevan los códigos de SR1076, otro producto de la tienda; no se publica con los códigos de otro producto mientras la tienda no los corrija.' },
    { model: 'SS1003', reason: 'Su propia página dice que su ficha técnica todavía no está y que sus materiales, su tipo de protección y sus aplicaciones deben validarse antes de publicarlo; no se publica mientras la tienda no lo confirme.' },
    ...['SQ1004-HV', 'SR1036A-15K', 'DZ1006N', 'SB1009N95CAV', 'SP1033G', 'SP1072K', 'SP1054-250NJ', 'SP1054-310NJ', 'SP1063', 'SP1063C', 'SP1065', 'SP1065C']
      .map(model => ({ model, reason: CUT_NAME })),
  ],
  brokenTexts: [
    { sha256: '1c2ae6cb5a9a78fa8f4362e949bc81062bb9d05f1144ca3b52f5bae6d02b249c', products: ['SR1035'], reason: 'La primera línea del resumen y de las características trae una palabra cortada y pegada a la siguiente.' },
    { sha256: '6bcd099123486b7fad3179888dc3e552da712b9b036bc430f9618d12d994299b', products: ['SR1021'], reason: 'Una línea del resumen y de las características da una cifra de horas que no puede ser.' },
    { sha256: 'f9385a70d06baad85cc36138a55436f55e0d347173b7e1ac11f60c7462dbdb4a', products: ['SR1003-45', 'SR1003-70', 'SR1003-90'], reason: 'Una línea del resumen y de las características trae una palabra sin su primera letra.' },
    { sha256: 'fa34a2f4626eb92226c8cc852a9479bb95b5470773335ff7b92058284ddc7efb', products: ['SR1028-N45', 'SR1028-N70', 'SR1028-N90'], reason: 'La primera línea del resumen y de las características perdió su primera palabra: no dice de qué parte del cono habla.' },
    { sha256: '1a9eda73c77f55decb64bd022a563a2c6ec30d49968579b30ed586327e81787e', products: ['SR1028-N90'], reason: 'Una línea del resumen y de las características trae una palabra sin su última letra.' },
    { sha256: '7549e748ca1ca912df7c8d69832cd8a1afccc93b51c77ecaf8723228d8b90241', products: ['SG1045'], reason: 'La característica se corta a la mitad, en unas comillas que abren.' },
  ],
  // Una característica que la página publica en inglés: se deja fuera por su huella; el sitio está en español.
  englishTexts: [
    { sha256: 'aadeba5181a955095dda9d5f5ab1f24a1ea000d11d08cb0d5d9bf000f18faf4a', products: ['SQ1005'], reason: 'Una característica de una sola palabra en inglés.' },
  ],
  nameFrom: 'title',
  variantSpecs: ['Color', 'Talla', 'Color / Talla', 'Sabor', 'Longitud', 'Capacidad'],
  dropSpecValuesStartingWith: ['Elige una opción'],
  documentLabels: { one: 'Ficha técnica del producto (PDF)', several: 'Ficha técnica del producto: {nombre} (PDF)' },
};
