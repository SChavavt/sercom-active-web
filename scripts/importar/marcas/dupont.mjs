// DuPont: lo que publica su sitio y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// El código es el «Estilo» de la página, y el nombre es el título seguido del código («DuPont Tyvek 800J TJ198T»). La
// descripción son las frases del principio del resumen. Las páginas no tienen categorías: todos sus productos son ropa
// de protección (overoles, capuchas, delantales, cubrezapatos). La primera fila de la tabla («Nombre: Descripción») es
// el encabezado de la tabla leído como fila, y la fila «Tallas» repite las tallas que ya dicen las variantes (su
// atributo se llama «Talla»): se quita cuando el producto tiene variantes con ese atributo. Las variantes son las
// tallas, sin código. No necesita lector.
export const settings = {
  approvedOn: '2026-11-23',
  modelLabels: ['Estilo'],
  defaultCategoryIds: ['ropa'],
  nameFrom: 'title',
  // El título es la marca y la tela («DuPont Tyvek 800J»): antes va lo que su página dice que es (su resumen o la fila
  // «Diseño»: «cubre zapatos», «cubrebotas», «Overol con capucha», «Delantal», «capucha»).
  nounsBeforeName: { FC450S: 'Cubre zapatos', FC454S: 'Cubrebotas', TJ198T: 'Overol', TY198T: 'Overol', TY273B: 'Delantal', TY657S: 'Capucha' },
  descriptionFrom: 'summary',
  dropSpecs: ['Nombre'],
  variantSpecs: [{ name: 'Tallas', attribute: 'Talla' }],
};
