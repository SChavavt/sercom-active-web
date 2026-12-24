// @ts-check
// La unidad que «Agregar a mi cotización» trae elegida cuando la ficha no tiene unidad de venta. Se usa al compilar
// (QuoteAdd.astro); aritmética de texto, sin datos.
//
// La mayoría de las fichas importadas no dice en qué unidad se vende el producto, y la primera de la lista es «pieza».
// Un guante o un calzado se pide por par: con «pieza» elegida, quien pide diez pares manda «10 piezas» sin darse cuenta.
// La unidad de venta de la ficha, si la tiene, manda siempre; esto solo cambia cuál de las unidades de siempre queda
// elegida al abrir la página. El visitante la puede cambiar y la ficha no gana una fila «Unidad de venta»: no es un
// dato del producto.
//
// Decide el nombre, porque la categoría «manos» también tiene mangas, clips y soportes, y la de calzado, cubrezapatos:
// el nombre empieza con guante, bota, borceguí, botín, zapato o tenis (en singular, plural o abreviado: «Gte.») y nada
// en la ficha dice que se vende de otra forma: desechable, por caja o paquete, una pieza suelta o una sola mano.
import { normalizeText } from './text.mjs';

/** @import { PublicProduct } from '../types/site.ts' */

/** Un producto que se usa en las dos manos o en los dos pies, por la primera palabra de su nombre. */
const PAIR_NAME = /^(?:guantes?|gtes?|botas?|botin(?:es)?|borcegui(?:es|s)?|zapatos?|tenis)(?![a-z])/;
/**
 * Guantes de un solo uso: se venden por caja. Lo dice el nombre, el resumen o una característica, con sus palabras o con
 * datos que solo llevan ellos: sin polvo, puño enrollado o el AQL (el control de calidad de los guantes por caja).
 */
const SINGLE_USE = /(?<![a-z])(?:desechables?|disposables?|un solo uso|single[- ]use|libres? de (?:latex y )?polvo|puno (?:enrollado|rolado)|aql)(?![a-z])/;
/** Lo mismo en el nombre: de 8 milésimas o menos, o un código que termina en PF («powder free», sin polvo). */
const THIN_NAME = /(?<![\d.])[2-8] (?:mil|milesimas)(?![a-z])|\dv?b?pfe?$/;
/** El nombre dice que se vende de otra forma: por caja o paquete, una pieza, una mano, o es un accesorio. */
const OTHER_NAME = /(?<![a-z])(?:caja|cajas|cja|paquete|paq|rollo|kit|juego|\d+ ?(?:piezas?|pzas?|pz)|derech[ao]|izquierd[ao]|mano (?:derecha|izquierda)|clip|porta ?guantes?|para (?:guantes?|botas?|autorrescatador))(?![a-z])/;

/**
 * «par» para un guante o un calzado sin unidad de venta que se pide por par; cadena vacía para lo demás.
 * @param {Pick<PublicProduct, 'name' | 'saleUnit' | 'summary' | 'characteristics'>} product
 * @returns {string}
 */
export function suggestedUnit(product) {
  if (product.saleUnit) return '';
  const name = normalizeText(product.name);
  if (!PAIR_NAME.test(name) || OTHER_NAME.test(name) || THIN_NAME.test(name)) return '';
  if (SINGLE_USE.test(normalizeText([product.name, product.summary, ...product.characteristics].join(' ')))) return '';
  return 'par';
}
