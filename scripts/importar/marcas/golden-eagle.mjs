// Golden Eagle: lo que publica su sitio y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// El título de cada página es el código del producto («PC100K-P2PD»), así que el nombre es el sustantivo de su
// categoría seguido del código («Arnés PC100K-P2PD»). Algunos productos están en una categoría más amplia que lo que
// son (una manga entre los guantes, un descensor entre el equipo para espacios confinados): llevan su propio
// sustantivo (`nouns`), el que abre el resumen de su página, y los soportes sacrolumbares van en ropa
// (`productCategories`). Sus características son las mismas tres frases genéricas en todos
// los productos: no se usan. La fila «Norma» de la tabla lleva las normas, y solo se admiten las filas de la lista
// revisada. Cuatro tablas que la revisión de lo bajado señala se revisaron y están bien (`acknowledged`). No necesita
// lector.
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
  documentLabels: { one: 'Ficha técnica del producto (PDF)', several: 'Ficha técnica del producto: {nombre} (PDF)' },
  // Cuatro tablas que la revisión señala y que se revisaron una por una: no están corridas.
  acknowledged: [{
    check: 'tablas-que-no-cuadran',
    products: ['AT-01', 'CSA-00', 'TL-04G', 'TLW01'],
    reason: 'Se revisaron sus tablas: en AT-01 y CSA-00 «Accesorio» es el valor de la fila «Sistema» (el tipo de sistema, como «Posicionamiento» en otros productos) y las demás filas tienen su nombre y su valor en su lugar; en TL-04G y TLW01 la tabla es una sola fila sin nombre con «N/A», que el importador deja fuera.',
  }],
};
