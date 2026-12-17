// Uvex: lo que publica el sitio de Honeywell y cómo lo lee el importador (docs/importar-un-catalogo.md).
//
// Las páginas bajadas son la protección de ojos y cara de Honeywell; solo las filas con `uvexInName` son productos de
// la marca Uvex, y las demás son de otra marca del mismo sitio. El fabricante no publica un código (`codes` guarda un
// nombre interno de la página): las fichas no llevan model, el nombre es el título y el id es «uvex-» y el nombre. La
// descripción son las frases del resumen; cuando el resumen es el título otra vez, las del primer párrafo de la
// descripción. Varias páginas están en inglés: todo su texto se deja fuera, también las líneas cortas. Los documentos
// son folletos en inglés sin etiqueta en la configuración: se dejan fuera y la ficha lleva su página.
import { cleanLines, sameText } from '../texto.mjs';

export const settings = {
  approvedOn: '2026-11-23',
  noModel: true,
  only: 'uvexInName',
  categories: {
    'Lentes de seguridad': { categoryIds: ['ojos-y-cara'] },
    'Gafas de seguridad': { categoryIds: ['ojos-y-cara'] },
  },
  nameFrom: 'title',
  englishPages: true,
  acknowledged: [
    { check: 'texto-en-ingles', max: 2, reason: 'Dos páginas de la marca están en inglés: englishPages deja fuera todo su texto, y quedan su nombre y sus normas.' },
  ],
};

/** Un resumen que es el título otra vez no es un resumen: la descripción sale del primer párrafo. */
export function reader(row) {
  if (sameText(cleanLines(row.summary), cleanLines(row.title))) row.summary = '';
  return row;
}
