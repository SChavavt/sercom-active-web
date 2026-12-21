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
  // Tres títulos son la marca y el modelo («Uvex Avatar OTG»): antes va lo que sus páginas dicen que son («gafas»).
  // «Uvex Avatar OTG» y «UVEX AVATAR PLUS OTG» llevan las mismas características y el mismo texto, y la tabla de la
  // primera nombra la familia «AVATAR PLUS»; pero no hay una foto que comparar (la de la segunda no se pudo bajar), ninguna
  // de las dos publica números de parte, y sus documentos son otros: quedan las dos.
  nounsBeforeName: Object.fromEntries(['uvex-avatar-otg', 'uvex-avatar-plus-otg', 'uvex-avatar-plus-otg-2']
    .map(page => [`https://automation.honeywell.com/mx/es/products/personal-protective-equipment/eye-protection/safety-eyewear/${page}`, 'Gafas'])),
  englishPages: true,
  // El servidor de las fotos de Honeywell (honeywell.scene7.com) no estaba permitido al bajar: la foto principal de
  // cada página, bajada aparte el 21 de diciembre de 2026 a su tamaño propio («?scl=1», nunca agrandada).
  mainPhotos: [
    { url: 'https://automation.honeywell.com/mx/es/products/personal-protective-equipment/eye-protection/safety-eyewear/uvex-avatar-plus-spectacles', file: 'fotos-agregadas/uvex-anteojos-uvex-avatar-plus.jpg', photoUrl: 'https://honeywell.scene7.com/is/image/Honeywell65/hon-ia-ppe-eye-protection-honeywell-avatar-plus-clr-hsaf?scl=1', reason: 'El servidor de su foto principal no estaba permitido al bajar; es la misma foto.' },
    { url: 'https://automation.honeywell.com/mx/es/products/personal-protective-equipment/eye-protection/safety-eyewear/uvex-avatar-plus-otg', file: 'fotos-agregadas/uvex-gafas-uvex-avatar-plus-otg.jpg', photoUrl: 'https://honeywell.scene7.com/is/image/Honeywell65/hon-ia-ppe-eyewear-uvex-avatar-plus-otg?scl=1', reason: 'El servidor de su foto principal no estaba permitido al bajar; es la misma foto.' },
  ],
  acknowledged: [
    { check: 'texto-en-ingles', max: 2, reason: 'Dos páginas de la marca están en inglés: englishPages deja fuera todo su texto, y quedan su nombre y sus normas.' },
  ],
};

/** Un resumen que es el título otra vez no es un resumen: la descripción sale del primer párrafo. */
export function reader(row) {
  if (sameText(cleanLines(row.summary), cleanLines(row.title))) row.summary = '';
  return row;
}
