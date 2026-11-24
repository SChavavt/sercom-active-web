// Golden Eagle: lo que publica su sitio y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// El título de cada página es el código del producto («PC100K-P2PD»), así que el nombre es el sustantivo de su
// categoría seguido del código («Arnés PC100K-P2PD»). Sus características son las mismas tres frases genéricas en todos
// los productos: no se usan. La fila «Norma» de la tabla lleva las normas, y solo se admiten las filas de la lista
// revisada. No necesita lector.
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
  documentLabels: { one: 'Ficha técnica del producto (PDF)', several: 'Ficha técnica del producto: {nombre} (PDF)' },
};
