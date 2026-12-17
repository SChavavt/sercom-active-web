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
  descriptionFrom: 'summary',
  dropSpecs: ['Nombre'],
  variantSpecs: [{ name: 'Tallas', attribute: 'Talla' }],
};
