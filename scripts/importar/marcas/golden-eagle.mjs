// Golden Eagle: lo que publica su sitio y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// El título de cada página es el código del producto («PC100K-P2PD»), así que el nombre es el sustantivo de su
// categoría seguido del código («Arnés PC100K-P2PD»). Algunos productos están en una categoría más amplia que lo que
// son (una manga entre los guantes, un descensor entre el equipo para espacios confinados): llevan su propio
// sustantivo (`nouns`), el que abre el resumen de su página, y los soportes sacrolumbares van en ropa
// (`productCategories`). Sus características son las mismas tres frases genéricas en todos
// los productos: no se usan. La fila «Norma» de la tabla lleva las normas, y solo se admiten las filas de la lista
// revisada. Dos tablas que la revisión de lo bajado señala se revisaron y están bien (`acknowledged`).
//
// Es equipo para trabajo en alturas: una medida que no puede ser (sus dos unidades dicen cantidades distintas) o que la
// misma página contradice (una longitud en el resumen y otra en la tabla) no se publica: se deja fuera por la huella de
// su texto (`brokenTexts`), sin copiarla ni corregirla aquí. Cuando no se sabe cuál de las dos es la buena, se dejan fuera
// las dos, y la ficha conserva el enlace a la página del fabricante. El resumen es una sola línea: la huella es la de la
// frase, y la descripción se detiene antes de ella. Una variante cuya etiqueta es una de esas medidas lleva su código
// (`codeAsLabel`). No necesita lector.

/** Los motivos de las medidas que no se publican, sin copiarlas. */
const IMPOSSIBLE = 'Una medida que no puede ser: sus dos unidades dicen cantidades distintas.';
const CONTRADICTED = 'El resumen y la tabla de la misma página dan medidas distintas, y no se sabe cuál es la buena: no se publica ninguna.';
const CONTRADICTED_LABEL = 'La etiqueta es una longitud que la misma página contradice: la variante lleva su código.';
const GLUED_OR_CUT = 'El valor trae las letras de la marca registrada pegadas a la palabra, o una palabra sin su primera letra.';

export const settings = {
  approvedOn: '2026-11-23',
  modelLabels: ['Modelo'],
  titleIsModel: true,
  skip: [
    { model: 'NUEVO', reason: 'Su título y su número dicen «NUEVO»: el fabricante no publica el código de ese producto.' },
  ],
  categories: {
    Arneses: { categoryIds: ['alturas'], noun: 'Arnés' },
    'Eslingas amortiguador': { categoryIds: ['alturas'], noun: 'Eslinga con amortiguador' },
    'Eslingas posicionamiento': { categoryIds: ['alturas'], noun: 'Eslinga de posicionamiento' },
    Autoretractiles: { categoryIds: ['alturas'], noun: 'Autorretráctil' },
    Anclaje: { categoryIds: ['alturas'], noun: 'Anclaje' },
    'Líneas de vida': { categoryIds: ['alturas'], noun: 'Línea de vida' },
    'Espacios confinados': { categoryIds: ['alturas'], noun: 'Equipo para espacios confinados' },
    Accesorios: { categoryIds: ['alturas'], noun: 'Accesorio para trabajo en alturas' },
    'Sujetadores de herramientas': { categoryIds: ['alturas'], noun: 'Sujetador de herramientas' },
    Kits: { categoryIds: ['alturas'], noun: 'Kit para trabajo en alturas' },
    Guantes: { categoryIds: ['manos'], noun: 'Guante' },
  },
  nameFrom: 'noun',
  nouns: {
    // Guantes: mangas.
    K118: 'Manga', K218: 'Manga', KB218: 'Manga', KC218: 'Manga',
    // Accesorios.
    'CS-825': 'Soporte sacrolumbar', 'CS-825T': 'Soporte sacrolumbar', 'CS-826': 'Soporte sacrolumbar', 'CS-826T': 'Soporte sacrolumbar',
    'CSA-00': 'Cinturón de seguridad', 'CSA-01': 'Cinturón de seguridad', 'CSA-02': 'Cinturón de seguridad', 'CSA-03': 'Cinturón de seguridad',
    'CSA-TE-R': 'Cinturón de seguridad', 'CSAR-01PL2': 'Cinturón minero', 'CSAR-01PL2T': 'Cinturón minero', 'AT-01': 'Línea anti-trauma',
    // Líneas de vida.
    N602: 'Sujetador de caídas', N610: 'Sujetador de caídas', N619T: 'Sujetador de caídas', N621: 'Sujetador de caídas', N623: 'Sujetador de caídas',
    'CP-5': 'Contrapeso',
    // Eslingas de posicionamiento.
    'BA-TE': 'Bandola', 'BATE-CFE-Z': 'Bandola', 'BATE-KN2D': 'Bandola', 'BATE-Z2': 'Bandola', LR050: 'Bandola',
    // Sujetadores de herramientas.
    'TL-04G': 'Sujetador para cascos', TLW01: 'Muñequera de seguridad',
    // Espacios confinados (GE-6600 y GESA170 conservan el sustantivo de la categoría).
    'N506-SILVER': 'Descensor', SA08LA020: 'Descensor', 'GE-4030': 'Camilla de rescate', 'GE-AS001': 'Silla de trabajo',
    SA08LA015: 'Eslinga de rescate', SA08LA022: 'Puño bloqueador', SA08LA024: 'Abrazadera para cuerda', SA08LA025: 'Pedal regulable',
    SA08LA026: 'Eslinga en Y', SA08LA305: 'Brazo Davit', SA08LA314: 'Polea simple', SA08LA315: 'Polea doble',
  },
  productCategories: { 'CS-825': ['ropa'], 'CS-825T': ['ropa'], 'CS-826': ['ropa'], 'CS-826T': ['ropa'] },
  features: false,
  normSpecs: ['Norma'],
  specNames: [
    'Sistema', 'Color', 'Capacidad', 'Peso', 'Banda', 'Longitud',
    'Material', 'Ganchos', 'Tallas', 'Talla', 'Elongación máxima', 'Fuerza máxima de caída',
    'Herrajes', 'Accesorios', 'Anillos D', 'Cinturón', 'Puntos de ajuste', 'Hebillas',
    'Mecanismo', 'Nota', 'Tamaño', 'Carcasa', 'Longitud de cable', 'Indicador de caídas',
    'Distancia máx. de detención', 'Empaque', 'Nivel corte', 'Cable', 'Anillo "D"', 'Hebilla',
    'Longitudes', 'Aplicación', 'Diámetro', 'Calibre', 'Anillo D', 'Pasador',
    'Ajuste', 'Respaldo de foam', 'Tirantes', 'Varillas plasticas', 'Uso', 'Peso del producto',
    'Respaldo', 'Tipo de diseño', 'Ancho de viga', 'Cuerpo', 'Roldana', 'Resistencia a la ruptura',
    'Carga de trabajo', 'Recubrimiento', 'Contenido', 'Ventajas', 'Resistencia a la tensión', 'Usuarios a conectar',
    'Porta herramientas', 'Tercer cinto', 'Ajuste extra', 'Dimenciones de la base', 'Longitud del brazo de la pluma', 'Anillo d',
    'Agarrasogas', 'Accesorio', 'Diseño', 'Para cuerda', 'Asas', 'Cuerda',
    'Rodillo', 'Poleas', 'Ascensor', 'Carabineros', 'Bolsa', 'Capacidad carga min. - máx.',
    'Resistencia estática', 'Longitud cuerda', 'Dimensiones', 'Velocidad máx. de decenso', 'Herraje', 'Carga máxima',
    'Rotación manual', 'Alcance máximo', 'Altura máx. de evaluación', 'Marcado', 'Embalaje de unidad', 'Tamaño de cartón',
    'Cantidad de cartón', 'Fondo interior', 'Puño', 'Gancho', 'Complemento',
  ],
  // Dos guantes publican «Talla: 44474»: una hoja de cálculo volvió fecha un rango de tallas. La fila se deja fuera.
  dropValues: [{ value: '44474', products: ['10030', '11030'] }],
  codeAsLabel: true,
  brokenTexts: [
    // Medidas que no pueden ser: la fila de la tabla o, en SA08LA015, también la frase del resumen.
    { sha256: 'b05d65106ad63dc82efd544425b75dd9558ce11875026c85575970cf7fb02664', products: ['SAX-DG'], reason: IMPOSSIBLE },
    { sha256: '22ab2b0a6feae5111853894fb087ae14b506cd4f583d9ed3431d4e4185fd9c92', products: ['LRV10'], reason: IMPOSSIBLE },
    { sha256: '725ad2b05c7fbeb13dd0b5babbeb3cdea11408bd4025cee8e37cb9b821d36754', products: ['GESA170'], reason: IMPOSSIBLE },
    { sha256: '1d38f7be72732746f27750590570c167b8a1564e9e08c4a249459cbe5d0d4c5e', products: ['SA08LA015'], reason: IMPOSSIBLE },
    { sha256: 'c2da188ff39edd270d03c896d9c50c3d2770eff33d0c13586c52ab3e9755a5f3', products: ['SA08LA015'], reason: IMPOSSIBLE },
    { sha256: 'a9cae2723fab45f0ef99897ded44b7d5a7c9a6db89cbd96bf82d330b1a839052', products: ['SA08LA020'], reason: IMPOSSIBLE },
    { sha256: 'adf66851753f9b55f8712aa94a32eb67cdd2fec52e08166668ac58c6b1fc63f6', products: ['SA08LA022'], reason: IMPOSSIBLE },
    { sha256: 'a462e22b7deb87d17f732f5ddc77ee3de7b8fd91118c7e7284d47e1b5474a751', products: ['SA08LA025'], reason: IMPOSSIBLE },
    // El resumen y la tabla se contradicen. LR400: el diámetro de la cuerda.
    { sha256: 'bdd894b2069ece7694b8f4ff8d96471af7d10d7e55106f25fcdf111ba048395d', products: ['LR400'], reason: CONTRADICTED },
    { sha256: '63ca4fbe3b976ad51e52455e27b55044e8bddbed8d5d09539c9de1f29e8e1c61', products: ['LR400'], reason: CONTRADICTED },
    // LR100-R: la longitud.
    { sha256: '5804e5c25fa96b6c620ae8f98ed61fbb668d4ae7f8023a5838b6833d65e024f4', products: ['LR100-R'], reason: CONTRADICTED },
    { sha256: '4237e337a6edcfc01fd6ed6565af128524d9fc9f5cd39ad6b8adceb528ee1bb1', products: ['LR100-R'], reason: CONTRADICTED },
    // SAP-G: el ancho de la banda; y su fila «Longitud» lleva los ganchos, no una longitud.
    { sha256: '45bafa42120e17ba6d4b1a3b2c9a279d8f80dc9951ecb74ef96bdd3892979ba0', products: ['SAP-G'], reason: CONTRADICTED },
    { sha256: 'cd717c3e256ebba6faae6b5ec443e142167c24e6d301bac718805e78f0b2fd99', products: ['SAP-G'], reason: CONTRADICTED },
    { sha256: 'a9d49a71eadccf574bda68792d520e8e29520531517d9319fa0857156557f90f', products: ['SAP-G'], reason: 'El valor de la fila «Longitud» es el de los ganchos, no una longitud.' },
    // Las bandolas: la longitud máxima y la mínima.
    { sha256: '22a4c4b51ac6f1d402cf6f46b513aa521056f015964fc33fee9afb3269818805', products: ['BATE-CFE-Z', 'BATE-KN2D', 'BATE-Z2'], reason: CONTRADICTED },
    { sha256: '09761ca59fef60b2fdfd0d7a3f59ae0d9ae0cc3d51925edee6f9d853bf682db5', products: ['BATE-CFE-Z'], reason: CONTRADICTED },
    { sha256: 'd5b0e43199cbe9e8151a86fbd938faea00e443c240d6cfd40929c37618d9a555', products: ['BATE-KN2D'], reason: CONTRADICTED },
    { sha256: '001e5e9823fb6658f3fdc25277021c3ae636e65e7eed9ede803b59f7dcef6a73', products: ['BATE-Z2'], reason: CONTRADICTED },
    // Los anclajes PF: la longitud intermedia. La descripción se detiene antes de la primera de sus longitudes.
    { sha256: 'cab04916c8b367c42619c98f395da3de5486eabb3752c5cbe720344982270481', products: ['PF-00'], reason: CONTRADICTED },
    { sha256: 'e092e69071b6bf50d9409cff0f2dcd8b3af453dfa69501b9e60b7e392d037402', products: ['PF-00'], reason: CONTRADICTED },
    { sha256: 'cfa8fb44411f27bbc4e0faa7ad22bb61b5391e7991a2d78d32232c7b698531d4', products: ['PF-101'], reason: CONTRADICTED },
    { sha256: 'f7e731583a162a16dad3ad222241cdc1d14c1b96ccb265fabd29272a8b9a9eb0', products: ['PF-101'], reason: CONTRADICTED },
    { sha256: '1c5f4951da02795060d09772a48f3a4f9e69c20a58f29135d85608a71e7211f9', products: ['PF-201'], reason: CONTRADICTED },
    { sha256: '2646e8effbc7e17df6ce9cd10ddf29f68a6c91fe97fc90f43e9598bb0de920fe', products: ['PF-201'], reason: CONTRADICTED },
    { sha256: 'd3c25b4781a2fc9628cbdb4f857510f47719dff6e37a676f5c8f225b881fb852', products: ['PF-201D'], reason: CONTRADICTED },
    { sha256: '33daddea5d07afa66e1113190a241f4e6f416059ea36df002e1b9d836df5d731', products: ['PF-201D'], reason: CONTRADICTED },
    { sha256: 'cdf0c402c762b0311f4bc6b413df59a5171e936dc257e66560b676edafe9a924', products: ['PF-301'], reason: CONTRADICTED },
    { sha256: '1c87d330d4cd75e4ccef1060f9ec06594552a8675dfb96b0dc1bf255e571b58c', products: ['PF-301'], reason: CONTRADICTED },
    { sha256: 'a62a5b5b1ee8b9f9f0b26d5053fb68512cf8869c8ab8c2abc47a6a96774292a2', products: ['PF-Z00'], reason: CONTRADICTED },
    { sha256: 'df42f7a5ab79332988d161e2334949faa1533a8e2c8efa99ca4040e8ef85e267', products: ['PF-Z00'], reason: CONTRADICTED },
    { sha256: 'b8236d8607710d5c0eb5b9ac83189d280da70eee268e409a39b5e0ce6d416523', products: ['PF-Z00D'], reason: CONTRADICTED },
    { sha256: 'e7c51c73040048c58964522264701ffcafce889b4f4e8d9de6fd51eeb283394a', products: ['PF-Z00D'], reason: CONTRADICTED },
    { sha256: '46f456d341dbe460d1668f92aa5dda25a5fdcf8dfe37fe2a6b8c37a0e2b58e91', products: ['PF-00', 'PF-101', 'PF-201'], reason: CONTRADICTED_LABEL },
    { sha256: '3d8f46888a19ca4c9c42af1791de23d4282980c6110373fb16b3d8103b827fa1', products: ['PF-Z00'], reason: CONTRADICTED_LABEL },
    // LR300-A: la longitud máxima, en metros y en pies.
    { sha256: 'd5983556adcf72b63e2b5cadc3d3a978caa4b21c2e9a7048d62912f108f6c8c7', products: ['LR300-A'], reason: CONTRADICTED },
    { sha256: '553759c6cb27f05d3282ac48dcf40a7943269675537dad09bfd57d1dd7b36a3d', products: ['LR300-A'], reason: CONTRADICTED },
    { sha256: '75f7172cf9946dff1bd51ac134a6fe56065d126f2f77c6aeedc0ce4163ecbadf', products: ['LR300-A'], reason: CONTRADICTED_LABEL },
    // PC100K-AN1P2E: una frase con los anillos D repetidos a la mitad; su tabla los cuenta bien.
    { sha256: '867d13e342d338c5fedb592a63f0134730a0ec128f148d4b8e267eab711d3a42', products: ['PC100K-AN1P2E'], reason: 'La frase repite una parte de sí misma y cuenta anillos D de más.' },
    // Palabras cortadas y pegadas.
    { sha256: '1929638f51b38b42205d133cf0f24e3b3819416b4da7f0af0b24d3613daf39b8', products: ['BATE-CFE-Z', 'BATE-Z2'], reason: GLUED_OR_CUT },
    { sha256: 'a6436f03520618cbc59068638976005e370873464e3ee75922a7281269216568', products: ['ULT300-KPD'], reason: GLUED_OR_CUT },
  ],
  documentLabels: { one: 'Ficha técnica del producto (PDF)', several: 'Ficha técnica del producto: {nombre} (PDF)' },
  // Dos tablas que la revisión señala y que se revisaron: no están corridas.
  acknowledged: [{
    check: 'tablas-que-no-cuadran',
    products: ['AT-01', 'CSA-00'],
    reason: 'Se revisaron sus tablas: «Accesorio» es el valor de la fila «Sistema» (el tipo de sistema, como «Posicionamiento» en otros productos), aunque otro producto tenga una fila con ese nombre, y las demás filas tienen su nombre y su valor en su lugar.',
  }],
};
