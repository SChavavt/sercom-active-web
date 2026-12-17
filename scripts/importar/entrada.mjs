// Lo que bajan los programas de descarga y lee el importador: el contrato de entrada (docs/importar-un-catalogo.md).
//
// `<carpeta>/productos.jsonl`: un objeto JSON por línea, uno por página de producto. Las claves que se leen:
//   url          la página del producto en el sitio del fabricante
//   fetchedAt    cuándo se bajó (la fecha de la ficha, `source.checkedOn`)
//   status       la respuesta HTTP de la página (solo se lee la que respondió 200)
//   lang         el idioma que declara la página
//   title        el título del producto
//   codes        [{ label, value }]: los códigos que publica la página («Modelo», «SKU»…)
//   breadcrumbs  la ruta de la página
//   categories   los nombres de las categorías del fabricante para el producto
//   summary      el resumen (un texto, con sus saltos de línea)
//   description  la descripción, una lista de párrafos o de líneas
//   features     una lista de líneas
//   specs        [{ name, value }]: la tabla de especificaciones
//   variants     [{ label, attributes, code, slug? }]
//   norms        una lista de designaciones de normas
//   documents    [{ label, url }]
//   images       [{ role: 'main' | …, url, file, format, width, height, bytes, sha256 }], `file` relativo a la carpeta
// Cualquier clave puede faltar o venir vacía; una marca puede agregar claves suyas (`uvexInName`); las demás se ignoran.
// `<carpeta>/imagenes/`: las fotos bajadas.
//
// Este módulo es puro: recibe el texto del archivo y devuelve las filas.

import { formatCount } from '../../src/lib/pagination.mjs';

/** El archivo de filas dentro de la carpeta de una marca. */
export const ROWS_FILE = 'productos.jsonl';

const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Las filas de productos.jsonl. Una línea vacía no cuenta; una que no es JSON, o que no es un objeto, detiene la
 * lectura con una frase que dice cuál y qué hacer.
 * @param {string} text
 * @returns {{ rows: Record<string, any>[], error: string | null }}
 */
export function parseRows(text) {
  const rows = [];
  const lines = String(text).split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      return { rows: [], error: `La línea ${formatCount(index + 1)} de ${ROWS_FILE} no es JSON; vuelve a bajar los datos de la marca o corrige el programa que los bajó.` };
    }
    if (!isRecord(value)) return { rows: [], error: `La línea ${formatCount(index + 1)} de ${ROWS_FILE} no es un objeto con los datos de una página; vuelve a bajar los datos de la marca.` };
    rows.push(value);
  }
  return { rows, error: null };
}

/** Un texto de una fila, o '' si no es un texto. */
export const textOf = value => (typeof value === 'string' ? value : '');
/** Una lista de una fila, o [] si no es una lista. */
export const listOf = value => (Array.isArray(value) ? value : []);

/**
 * La dirección de una página o un documento con la diagonal doble después del servidor escrita una sola vez
 * («https://sitio.mx//producto/» → «https://sitio.mx/producto/»), como la abre el navegador.
 * @param {unknown} value
 */
export const fixAddress = value => textOf(value).replace(/^(https:\/\/[^/?#]+)\/\/+/, '$1/');

/**
 * Cómo se compara la página de un producto con la fuente de una ficha escrita a mano: la dirección sin su fragmento y
 * sin la diagonal final.
 * @param {unknown} value
 */
export const pageAddress = value => fixAddress(value).replace(/#.*$/, '').replace(/\/+$/, '');

/** Cómo nombran los avisos a una fila: su título o, sin título, su dirección. */
export const rowName = row => textOf(row?.title).trim() || textOf(row?.url);

/** La foto principal de una fila (`images[role = main]`), o `undefined`. */
export const mainImage = row => listOf(row?.images).find(image => isRecord(image) && image.role === 'main');

/** ¿La fila es de una página que respondió 200? */
export const answered = row => row?.status === 200;
