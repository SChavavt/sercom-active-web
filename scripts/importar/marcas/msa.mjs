// MSA: lo que publica su sitio de México y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// La primera categoría de cada página es su familia y la segunda su subfamilia. Solo las familias de equipo de
// protección personal entran; las de detección y análisis de gases, las de pasarelas y las de gestión de la energía
// quedan fuera de las diez categorías del sitio. Las subfamilias no deciden. Una página sin categorías se retiene.
//
// El fabricante no publica un código por producto (`codes` son los números de parte de sus variantes): las fichas no
// llevan model, el nombre es el título y el id es «msa-» y el nombre. La descripción son las frases del principio del
// primer párrafo de la descripción; el resumen es un lema y no se usa. Las características son `features`, una por
// línea también cuando una línea empieza con minúscula; de la tabla, solo las filas con nombre en español. Las variantes
// son los números de parte: la que está «Descontinuado» no se ofrece; su etiqueta es la descripción publicada del
// número de parte o, si no se puede usar, el número mismo. Los documentos son manuales con la etiqueta publicada.
//
// Una página con el título en inglés se retiene, y también la de unos visores cuya lista de variantes el escaneo del
// sitio lee como un teléfono. 37 direcciones del mapa del sitio responden 404: productos que MSA retiró y todavía
// lista. Dos páginas son la misma cuando tienen el mismo número después de «/p/», aunque la ruta cambie de idioma.

const ENGLISH_TITLE = 'Su título está en inglés: el nombre no se puede publicar.';
const PAGE = 'https://mx.msasafety.com/';

export const settings = {
  approvedOn: '2026-11-23',
  noModel: true,
  descriptionFrom: 'description',
  // Sus listas llevan elementos que empiezan con minúscula, uno debajo de otro: cada línea es un elemento.
  lowercaseJoins: false,
  specNames: ['Mercados', 'Aplicaciones', 'Opciones', 'Homologaciones y certificaciones', 'Material', 'Ventilación', 'Protección contra impactos', 'Tipo',
    'Tipo de arnés', 'Color', 'Empaquetado', 'Longitud', 'Tamaño', 'Protección dieléctrica', 'Garantía', 'Altura del artículo (mm)',
    'Ancho del artículo (mm)', 'Longitud del artículo (mm)', 'Vida útil'],
  variantsNotOffered: [{ attribute: 'Estado', value: 'Descontinuado' }],
  codeAsLabel: true,
  documentLabelsAsPublished: true,
  hold: [
    `${PAGE}Equipos-de-suministro-de-aire/Piezas-y-accesorios-para-ERA/p/000010001400003300?locale=es`,
    `${PAGE}Equipos-de-suministro-de-aire/Piezas-y-accesorios-para-ERA/p/000010000500003000?locale=es`,
    `${PAGE}Equipos-de-suministro-de-aire/Piezas-y-accesorios-para-ERA/p/000010009300002020?locale=es`,
    `${PAGE}Los-cascos-de-bomberos/Accesorios-de-los-cascos-para-bomberos/p/000360007000002004?locale=es`,
    `${PAGE}Los-cascos-de-bomberos/Los-cascos-de-bomberos/p/000360008000001001?locale=es`,
    `${PAGE}Protecci%C3%B3n-Contra-Ca%C3%ADdas/Accesorios/p/000230000200002002?locale=es`,
    `${PAGE}Protecci%C3%B3n-Contra-Ca%C3%ADdas/Conectores-de-anclaje/p/000200020700001007?locale=es`,
    `${PAGE}Protecci%C3%B3n-Contra-Ca%C3%ADdas/Retr%C3%A1ctiles/p/000200020000001003?locale=es`,
    `${PAGE}Protecci%C3%B3n-auditiva/Tapones-y-bandas/RIGHT-Reusable-Plugs/p/000090007700001051?locale=es`,
    `${PAGE}Protecci%C3%B3n-auditiva/Tapones-y-bandas/p/000090000500000001?locale=es`,
    `${PAGE}Protecci%C3%B3n-auditiva/Tapones-y-bandas/RIGHT-Foam-Plugs/p/000090007700001050?locale=es`,
    `${PAGE}Respiradores-Purificadores-de-Aire/Accesorios-para-m%C3%A1scaras/p/000050000500002605?locale=es`,
    `${PAGE}Respiradores-Purificadores-de-Aire/Accesorios-para-prueba-de-ajuste/Probed-Respirator-Facepieces-for-Fit-Testing/p/000100007500001131?locale=es`,
    `${PAGE}Respiradores-Purificadores-de-Aire/Equipos-respiratorios-filtrantes-asistidos-%28PAPR%29/p/000100003100001700?locale=es`,
    `${PAGE}Respiradores-Purificadores-de-Aire/Filtros-y-cartuchos/Particle-Filters/p/000050000200001020?locale=es`,
    `${PAGE}Respiradores-Purificadores-de-Aire/Filtros-y-cartuchos/Replacement-Gas-Mask-Canisters/p/000050000300001120?locale=es`,
    `${PAGE}Respiradores-Purificadores-de-Aire/Filtros-y-cartuchos/p/000050000200001120?locale=es`,
    `${PAGE}Respiradores-Purificadores-de-Aire/Filtros-y-cartuchos/p/000100001000001261?locale=es`,
    `${PAGE}Respiradores-Purificadores-de-Aire/M%C3%A1scara-de-Cara-Completa/p/000100000300001450?locale=es`,
  ].map(url => ({ url, reason: ENGLISH_TITLE })).concat([
    { url: `${PAGE}Protecci%C3%B3n-facial/Visores/Usos-Generales/p/000060007000001210?locale=es`,
      reason: 'En la lista de sus variantes, una etiqueta que termina en «0.04» va seguida de un número de parte que es su propia etiqueta, y el escaneo del sitio lee los dos juntos como un teléfono (R-RULE-24); su título tampoco dice qué producto es.' },
  ]),
  // Los títulos que no dicen qué es el producto (un uso: «Altas temperaturas»; una línea o un modelo: «B-Tech», «SavOX»):
  // antes va lo que su página (o una página hermana de su familia) dice que es: «visor», «orejera», «casco», «chaqueta»,
  // «traje», «rescatador», «equipo», «autorrescatador», «capucha», «máscara», «respirador», «lente», «orejeras»,
  // «goggles», «cartuchos». La página de accesorios para trabajo en alturas se llama «Accesorios»: su nombre es la
  // primera frase de su descripción, que dice cuáles son.
  nounsBeforeName: {
    ...Object.fromEntries(['Altas-temperaturas/p/000060007000001260', 'Uso-intenso-/p/000060007000001270', 'R%C3%A1fagas-por-arco-el%C3%A9ctrico/p/000060007000001240',
      'Malla-para-aplicaciones-generales-/p/000060007000001230', 'Uso-quimico-y-salpicaduras-/p/000060007000001220',
      'Soldadura%2C-cortado-y-aplicaciones-de-soldadura-fuerte/p/000060007000001250', 'p/000060007000011210'].map(path => [`${PAGE}Protecci%C3%B3n-facial/Visores/${path}?locale=es`, 'Visor'])),
    [`${PAGE}Protecci%C3%B3n-auditiva/Arn%C3%A9s-de-cabeza%2C-orejeras-pasivas/Modelo-XLS/p/000090010000001000?locale=es`]: 'Orejera',
    [`${PAGE}Protecci%C3%B3n-auditiva/Arn%C3%A9s-de-cabeza%2C-orejeras-pasivas/Economuff-Posici%C3%B3n--M%C3%BAltiple/p/000090000200009001?locale=es`]: 'Orejera',
    [`${PAGE}Protecci%C3%B3n-auditiva/Arn%C3%A9s-de-cabeza%2C-orejeras-electr%C3%B3nicas/p/000090007900001059?locale=es`]: 'Orejeras',
    [`${PAGE}Los-cascos-de-bomberos/Los-cascos-de-bomberos/p/000360009500001000?locale=es`]: 'Casco',
    [`${PAGE}Trajes-de-Protecci%C3%B3n-para-Bomberos//p/B-Tech?locale=es`]: 'Chaqueta',
    [`${PAGE}Trajes-de-Protecci%C3%B3n-para-Bomberos//p/ErgotechAction2?locale=es`]: 'Traje',
    [`${PAGE}Protecci%C3%B3n-Contra-Ca%C3%ADdas/Productos-para-espacios-confinados/p/000200040000001002?locale=es`]: 'Rescatador',
    [`${PAGE}Respiradores-Purificadores-de-Aire/Equipos-respiratorios-filtrantes-asistidos-%28PAPR%29/OptimAir%C2%AE-3000/p/000100003000001630?locale=es`]: 'Equipo',
    [`${PAGE}Equipos-de-suministro-de-aire/Autorrescatadores/SavOX/p/000270000100001002?locale=es`]: 'Autorrescatador',
    [`${PAGE}Equipos-de-suministro-de-aire/Equipos-respiratorios-de-escape/S-Cap-Air/p/000010001600001306?locale=es`]: 'Capucha',
    [`${PAGE}Respiradores-Purificadores-de-Aire/Equipos-respiratorios-de-escape/Smokehood/p/000100002100001560?locale=es`]: 'Capucha',
    [`${PAGE}Respiradores-Purificadores-de-Aire/M%C3%A1scara-de-Cara-Completa/UltraElite/p/000050000500001084?locale=es`]: 'Máscara',
    [`${PAGE}Equipos-de-suministro-de-aire/Equipos-respiratorios-de-escape/TransAire-5-y-TransAire-10/p/000010001600001305?locale=es`]: 'Respirador',
    [`${PAGE}Protecci%C3%B3n-visual/Gafas-de-seguridad/Seguridad-Arctic-II-Pro/p/0000300005W1001494?locale=es`]: 'Lente',
    [`${PAGE}Protecci%C3%B3n-visual/Gafas-de-seguridad/Seguridad-Motion-Fit/p/000030000700051151?locale=es`]: 'Lente',
    [`${PAGE}Protecci%C3%B3n-visual/Gafas-integrales-de-seguridad/Protecci%C3%B3n-Visual-Sightgard%C2%AE-iV/p/000030000700001151?locale=es`]: 'Goggles',
    [`${PAGE}Respiradores-Purificadores-de-Aire/Filtros-y-cartuchos/Advantage-Qu%C3%ADmicos-y-Combinados/p/000100001100001210?locale=es`]: 'Cartuchos',
  },
  names: {
    [`${PAGE}Protecci%C3%B3n-Contra-Ca%C3%ADdas/Accesorios/Accesorios/p/000230000200002001?locale=es`]: 'Accesorios y complementos para equipo de protección personal para trabajo en alturas',
  },
  // Lo que es para soldar va también a soldadura, como lo dicen su título y su texto («para soldadura», «Soldador»,
  // «Ideales para soldadura por gas»).
  productCategories: {
    [`${PAGE}Protecci%C3%B3n-Contra-Ca%C3%ADdas/Arneses-de-cuerpo-completo/Arn%C3%A9s-de-cuerpo-entero-para-soldadura-V-FORM%C2%AE/p/000200010400001021?locale=es`]: ['alturas', 'soldadura'],
    [`${PAGE}Protecci%C3%B3n-Contra-Ca%C3%ADdas/L%C3%ADneas-de-vida-con-absorbedor-de-impacto/L%C3%ADneas-de-Vida-Soldador-V-SERIES/p/000230000200004004?locale=es`]: ['alturas', 'soldadura'],
    [`${PAGE}Protecci%C3%B3n-facial/Visores/Soldadura%2C-cortado-y-aplicaciones-de-soldadura-fuerte/p/000060007000001250?locale=es`]: ['ojos-y-cara', 'soldadura'],
  },
  categories: {
    // Las familias de equipo de protección personal.
    'Protección Contra Caídas': { categoryIds: ['alturas'] },
    'Respiradores Purificadores de Aire': { categoryIds: ['respiratoria'] },
    'Equipos de suministro de aire': { categoryIds: ['respiratoria'] },
    'Protección de la cabeza': { categoryIds: ['cabeza'] },
    'Los cascos de bomberos': { categoryIds: ['cabeza'] },
    'Protección visual': { categoryIds: ['ojos-y-cara'] },
    'Protección facial': { categoryIds: ['ojos-y-cara'] },
    'Protección auditiva': { categoryIds: ['auditiva'] },
    'Trajes de Protección para Bomberos': { categoryIds: ['ropa'] },
    // Las demás familias.
    'Análisis de combustión': 'out',
    'Análisis de procesos': 'out',
    'Análisis e identificación de refrigerantes': 'out',
    'Detección de fugas': 'out',
    'Detectores Fijos y de llama (fuego)': 'out',
    'Detectores Portátiles': 'out',
    'Gestión de la energía': 'out',
    'IIoT Gateways': 'out',
    'Infraestructura conectada': 'out',
    // Las subfamilias no deciden.
    Accesorios: null, 'Accesorios de los cascos para bomberos': null, 'Accesorios para cascos': null, 'Accesorios para máscaras': null,
    'Accesorios para prueba de ajuste': null, Analizadores: null, 'Analizadores de oxígeno de proceso': null, 'Arneses de cuerpo completo': null,
    'Arnés de cabeza, orejeras electrónicas': null, 'Arnés de cabeza, orejeras pasivas': null, Autorrescatadores: null, Botellas: null,
    'Carro de servicios de aire acondicionado (integrado)': null, Cascos: null, 'Cascos estilo jet': null, 'Cascos modernos para bomberos y socorristas': null,
    'Cascos tradicionales': null, 'Componentes y accesorios para línea de aire': null, 'Conectores de anclaje': null, 'Conjuntos y accesorios para calibración': null,
    'Conjuntos, accesorios y gas para calibración': null, Controladores: null, Controllers: null, 'Detección de gases aspirados': null,
    'Detección puntual de gases': null, 'Detector de fugas portátiles': null, 'Detectores de gas': null, 'Detectores de llamas': null,
    'Equipos de protección respiratoria autónomos (ERA)': null, 'Equipos de protección respiratoria autónomos de circuito cerrado': null,
    'Equipos respiratorios con línea de aire': null, 'Equipos respiratorios de escape': null, 'Equipos respiratorios filtrantes asistidos (PAPR)': null,
    'Filtros y cartuchos': null, 'Gafas de seguridad': null, 'Gafas integrales de seguridad': null, 'Herramientas HVAC': null,
    'Kits de protección contra caídas': null, 'Líneas de vida con absorbedor de impacto': null, 'MSA Grid': null, Mentoneras: null,
    'Montaje en casco, orejeras pasivas': null, Multigas: null, 'Máscara de Cara Completa': null, Máscaras: null, 'Máscaras desechables': null,
    OEMs: null, 'Otros análisis de gases': null, 'Parasense Platform': null, 'Particulate Hood': null, 'Piezas y accesorios para ERA': null,
    Portavisores: null, Portátiles: null, 'Productos complementarios para ERA': null, 'Productos para espacios confinados': null,
    'Productos para rescate/descenso': null, Repuestos: null, 'Respirador de Media Cara': null, Retráctiles: null, SMC: null,
    'Sensores y accesorios': null, 'Sistema de acondicionamiento de muestras': null, 'Sistemas de Ingeniería': null, 'Sistemas de comunicación': null,
    'Sistemas horizontales y verticales': null, 'Sistemas para fuego y gas': null, 'Structural Firefighting Garments': null, 'System Integrators': null,
    'Tapones y bandas': null, 'Trazas de oxígeno y altas concentraciones': null, 'Uno o Dos Gas': null, Visores: null,
    'Volumen de refrigerante variable': null,
  },
  acknowledged: [
    { check: 'paginas-sin-200', max: 37, reason: 'Revisado: son productos que MSA retiró y todavía lista en el mapa de su sitio; responden 404.' },
    { check: 'misma-foto', max: 9, reason: 'Revisado: son pasarelas, bombas de vacío e identificadores de refrigerante de una misma familia, todos fuera de las diez categorías del sitio.' },
    { check: 'mismo-documento', max: 12, reason: 'Revisado: es el manual de una familia (las líneas de vida V-SERIES, los arneses V-FORM, V-FLEX y V-FIT) que cada página de la familia enlaza.' },
    { check: 'sin-codigo', max: 152, reason: 'MSA no publica un código por producto (noModel): estas páginas tampoco listan números de parte de variantes.' },
    { check: 'titulo-de-relleno', max: 1, reason: 'Revisado: es una página sin título ni categorías; se retiene por no tener categoría del sitio.' },
  ],
};

/** La misma página: el número después de «/p/», sin importar la ruta ni el idioma. */
export function pageKey(url) {
  return /\/p\/([^/?#]+)/u.exec(String(url ?? ''))?.[1];
}
