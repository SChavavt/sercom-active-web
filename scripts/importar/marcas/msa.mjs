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
// Las características y los valores de la tabla que la página publica en inglés se dejan fuera por su huella
// (`englishTexts`); los nombres de producto y de marca en inglés quedan.

const ENGLISH_TITLE = 'Su título está en inglés: el nombre no se puede publicar.';
const PAGE = 'https://mx.msasafety.com/';
/** Los motivos de los textos en inglés (`englishTexts`), sin copiarlos. */
const ENGLISH_FEATURE = 'Una característica que la página publica en inglés.';
const englishValue = row => `El valor de la fila «${row}» está en inglés, entero o en uno de sus elementos.`;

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
  // Lo que la página publica en inglés (una característica, o el valor de una fila de la tabla entero o en uno de sus
  // elementos) se deja fuera entero por su huella, en todas las páginas de la marca: el sitio está en español.
  englishTexts: [
    ...[
      'fba1280f41a99dcb8ddd59db56fa1ce91ceeb6ea2e1c6c649d251d2cd6cd5146',
      '6d230ad6725a894b2f0d6ab6075fb759b0678a4f4b7fa60110bd436e8469d9aa',
      'b954b25d8570d46f41092dc2176638c192767161a487b01b1e31679fa2c63856',
      '11ea6f942ca433f6fcc8575d3472ee1653873b7daf31ac3f70da397b88420484',
      '523a239d9e8887a4784228fd7a93e6e0d182962a95e6b974d6bc4bc1486778de',
      'f9ca09e7b2e63db5f61e7932e7c48042251a6efba9b5b0a4ce75ca8850489395',
      '8ded2b384940a83eb986da575b9efa40f1b03fd1d626bd91964cbb11502e0b42',
      '3530faacc0fe75e2e6bf855cc2673458f24d7e1665b130b346b3eeded3b3847c',
      'eedf5837450b9f72386252ac0c877af92ff8a7c8c322bcae153b64f1548cd4ff',
      'b8c491ae2866ad27d244ede760caf71d0ca2088792e344463450f25de6d78863',
      '4b367e1cd146b7de9de29d0313444a9118d770b68d4226a73a52cf4e02256a54',
      'b89d9605e1a92b436bfba3bc6bdb0b0da16160927a8186e0a665addccda637b0',
      '9379a6f45a46acee5afa0a708cf880c7253835a1d414db3565206ecac6327ad5',
      '4709200741cab206950d27c2635dc1ac0b01871dd762fe781643518072f4adeb',
      '2d6e8d6ebad614b117ed679edb7b832dd817e40d5eb7fd6505035daca5b31736',
      '0f05e577d8ad4eeebd4ad09100981da4d75389f8b3b04c27b87d69d70bc0d9b7',
      '8523f33141534f6fa3da54583d04a6896397ef54958564596d1a65c8e4013a50',
      '5e74c6cb53c76863f1f665125e45ba24f0aba5df303975bb5b37aca2e137002c',
    ].map(sha256 => ({ sha256, reason: ENGLISH_FEATURE })),
    ...[
      'd02721848a6b228d8c73c0e766ca95909abefbcbeae6d41287d0a508e4b41edf',
      'f003840d3fceb121d9a110f52f624b98930b7ac442ae559bd2821d4b434a07d8',
      '9dc7e90e56b2f2635e18b04c731ea09762e1acd223b106df46e0013851b532b1',
      '6973e9ec96196bce7fede39f889c4e4f49c73a14de15cf2e964466e45cf50903',
      '7d835f148a730dd6ec845327ba39dc33fe66ca3f4426906cf7152946a870db0b',
      'f3758ff7edae8e8f82ffe4330d099fe7ff4e6241c769ebc7ca8f4948ca7ebc0a',
      '344ee722516fcd13477497dd9d9174a3b2e52709d3c22e92e135a70d6fa97e49',
    ].map(sha256 => ({ sha256, reason: englishValue('Mercados') })),
    ...[
      '3615e7ff1cc8dcdfada0ff0ba8bb6efcddef2d57e4a9f74eabfcfe438996adb3',
      'ec1d8e27c064a6fab704e5b6a5ab4b523d453dbf66117e28378273faa9ff4ffe',
      '0c7415c90fec4e9ba3e79ce62b1e35275a71c34609f8a4b837b11c4eb2134f73',
      '6214c7d121de0e61b62f4b3c7c9b3b2ae5fc95d40c0f9d0fc254c0b4e8e26a43',
      '659616281e2efe2785859089a6dd58b5d30a1fa63d8ae3e61dedb48267ee58bf',
      'f2cc234b59f6f11668c4f216db23c370a1943603881a6e9913ea28cfaf95d9d4',
      'ae6bdf3722bb15b6a286c104f13c61d53bcf122713e8e92af684e51bcc8db03b',
      '77903d0a173d581c9b9377cd49263a8e7aef0c19e0b2a24101bd84a0476f7ffe',
      '4927a031f8619b7493d97cb80f73cca8d186c63642db6dda898adbd8f0156839',
    ].map(sha256 => ({ sha256, reason: englishValue('Aplicaciones') })),
    ...[
      '2ca04e90d4478bd3c4fcf5da7d557c2af70a07f98045db3f88644759ee3ebc20',
      'f68468b2c87219c5bf14fce798dca336e48ce23fc80cb484d91633ba429fe3ad',
      '46bfd4c802d939a55540cad1a1f61c61949a25b27f31d0dcd6d6941d48a99991',
      '756e20af61b76bb31c6f25657365693a8e0e56f539ce9186e94ac6702c9646cd',
      '0c10f13325b51072929a764a66c5815a200f494dfdf82ee6c8407e29075aedab',
      'bf9e3c902767e64ed9e9e23244d5978532eb850a0c63556392626994f991aed7',
      '3be4390872846821bef1a80aa85ae8116212085b61b667e418d7dd3222e6ada0',
      '4d8ecaad9928f93754af93d7eead81c7ea80c84de14e09a9b268b15e01d23b4d',
      '0afe35543fb7efc65b9738c197210b564a24b765bd0f188564ce8c697f890b9b',
      '8e6088340677eec29a2725bbfc4f1719642b8ffe992d8cd7482caaef9a00ab15',
      '4267d995e830f93fef2bc379657ac0997281a94823befe3222e64e7462d4e508',
      'c79b520d9d836d8f44d82c61235c4e78adafd94a7cca0cd64646ed5692e5d2f7',
      'b936bd75ec2d8577782af20ee2e447ff1572cbf04c947c1918e475abd6622520',
      '59196053f40ba85adb768850f7823443edd7eec372d36df94f7b0749ffcda595',
    ].map(sha256 => ({ sha256, reason: englishValue('Opciones') })),
    ...[
      '8a2cbe38e27cfd7acf90e2520b98c44b4b6fae3bf32586d3b78d0ea6f06b9dc7',
    ].map(sha256 => ({ sha256, reason: englishValue('Protección dieléctrica') })),
    ...[
      '0adc227b7ea59bcb013104dedb3ebd386dc41492b103bbce9e67ed7321c0400c',
      '90310618c7e738e69149e3520732d879953f9fe720e9ec0493aa82b0c40007b2',
      '2545178fdec2a9acd7f5c96bc22c2a2fd502446178e4a528794c7088d745bb00',
    ].map(sha256 => ({ sha256, reason: englishValue('Tipo de arnés') })),
    ...[
      '06efe38b9b7f12d8da8adc9f581b76c6ef108331c2d2c14bf3e386e0733bf49a',
      '43216ba443f07feca3fb75f5411e69951363c2a42829d50413c4113735a443cc',
    ].map(sha256 => ({ sha256, reason: englishValue('Material') })),
  ],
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
