// La prueba de origen: cada texto de una ficha importada que se supone del fabricante está en la página bajada de ese
// producto. Es lo que hace comprobable la primera ley del importador (nada se inventa y nada se reescribe) sin que nadie
// lea las fichas una por una. Es pura.
//
// Cómo prueba: el texto de la página es el de la fila bajada (la de la descarga, no la que devuelve el lector de la
// marca), cada texto limpio como lo limpia el importador (`readText`, texto.mjs) y todos en su orden, unidos con un
// espacio; así se encuentran también las líneas seguidas que un lector une. Un texto de la ficha tiene que estar ahí,
// tal cual, con palabras enteras a sus lados.
//
// Las piezas que no son del fabricante se excusan una por una y nada más: el código agregado al nombre, el sustantivo
// de una categoría de la configuración, una etiqueta del diccionario de variantes, las etiquetas de documentos de la
// configuración, un código usado como etiqueta (también entre paréntesis detrás de una etiqueta repetida) y la
// etiqueta que escribe el programa para la página del producto. Un texto que no se encuentra es un defecto del
// importador o del lector, y la importación se detiene (transformar.mjs).
import { DOCUMENT_NAME_MARK } from './ajustes.mjs';
import { listOf, pageAddress } from './entrada.mjs';
import { readText } from './texto.mjs';

/** La etiqueta del último documento de cada ficha: la página del producto en el sitio del fabricante. */
export const PRODUCT_PAGE_LABEL = 'Página del producto en el sitio del fabricante';

/** Los textos de un valor de la fila, en su orden: los de sus listas y objetos; de `attributes`, también los nombres. */
function textsOf(value, key, out) {
  if (typeof value === 'string') {
    const { text } = readText(value);
    if (text) out.push(text);
  } else if (Array.isArray(value)) {
    for (const item of value) textsOf(item, undefined, out);
  } else if (value && typeof value === 'object') {
    for (const [name, item] of Object.entries(value)) {
      if (key === 'attributes') textsOf(name, undefined, out);
      textsOf(item, name, out);
    }
  }
  return out;
}

/**
 * El texto de una página bajada: los textos de la fila, cada uno limpio, en su orden y unidos con un espacio.
 * @param {Record<string, unknown>} row la fila tal como se bajó
 */
export function pageText(row) {
  const out = [];
  for (const [key, value] of Object.entries(row ?? {})) textsOf(value, key, out);
  return out.join(' ');
}

const WORD = /[\p{L}\p{N}]/u;
/** El carácter de `text` que termina antes de `index` (un carácter fuera del plano básico cuenta entero). */
const charBefore = (text, index) => [...text.slice(Math.max(0, index - 2), index)].at(-1) ?? '';
const charAt = (text, index) => [...text.slice(index, index + 2)][0] ?? '';

/**
 * ¿Está `text` en `page`, tal cual y con palabras enteras? Si el texto empieza (o termina) con una letra o una cifra,
 * lo de antes (o lo de después) en la página no puede ser una letra ni una cifra: «Guante» no está en «Guantes».
 */
export function foundIn(page, text) {
  if (!text) return false;
  const first = charAt(text, 0);
  const last = [...text].at(-1) ?? '';
  for (let at = page.indexOf(text); at !== -1; at = page.indexOf(text, at + 1)) {
    const before = charBefore(page, at);
    const after = charAt(page, at + text.length);
    if ((!WORD.test(first) || !WORD.test(before)) && (!WORD.test(last) || !WORD.test(after))) return true;
  }
  return false;
}

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Los textos de una ficha que no se encuentran en su página bajada, con lo que cada uno es.
 * @param {Record<string, any>} record la ficha armada
 * @param {Record<string, unknown>} row la fila tal como se bajó
 * @param {Record<string, any>} settings la configuración de la marca
 * @returns {{ field: string, text: string }[]}
 */
export function proveOrigin(record, row, settings) {
  const page = pageText(row);
  const found = text => foundIn(page, text);
  const failures = [];
  const check = (field, text, ok) => { if (typeof text === 'string' && !ok) failures.push({ field, text }); };

  // El código: de la página, o el que la configuración da para esta página.
  const settingsCodes = Object.entries(settings.modelByUrl ?? {}).filter(([address]) => pageAddress(address) === pageAddress(record.source?.url)).map(([, code]) => code);
  if (record.model !== undefined) check('el código', record.model, found(record.model) || settingsCodes.includes(record.model));

  // El nombre: de la página; o lo de la página, o el sustantivo de una categoría de la configuración, seguido del código.
  const nouns = new Set(Object.values(settings.categories ?? {}).filter(entry => entry && typeof entry === 'object' && entry.noun).map(entry => entry.noun));
  const name = String(record.name ?? '');
  const suffix = record.model !== undefined ? ` ${record.model}` : null;
  const base = suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : null;
  check('el nombre', record.name, found(name) || (base !== null && (found(base) || nouns.has(base))));

  check('la descripción', record.description, found(record.description));
  listOf(record.characteristics).forEach((text, i) => check(`la característica ${i + 1}`, text, found(text)));
  for (const spec of listOf(record.specifications)) {
    check(`el nombre de la especificación «${spec.name}»`, spec.name, found(spec.name));
    check(`el valor de la especificación «${spec.name}»`, spec.value, found(spec.value));
  }
  listOf(record.standards).forEach((standard, i) => check(`la norma ${i + 1}`, standard.text, found(standard.text)));

  // Una variante: su etiqueta de la página o del diccionario, su código como etiqueta, o una de esas con su código entre
  // paréntesis; su código, de la página.
  const dictionary = new Set(Object.values(settings.variantLabels ?? {}));
  listOf(record.variants).forEach((variant, i) => {
    const code = variant.manufacturerCode;
    const plain = label => found(label) || dictionary.has(label) || (code !== undefined && label === code);
    const withCode = code !== undefined && String(variant.label).endsWith(` (${code})`) ? String(variant.label).slice(0, -` (${code})`.length) : null;
    check(`la variante ${i + 1}`, variant.label, plain(variant.label) || (withCode !== null && plain(withCode)));
    if (code !== undefined) check(`el código de la variante ${i + 1}`, code, found(code));
  });

  // Un documento: la etiqueta de la configuración (con el nombre de la página en la de varios), la de la página si la
  // configuración las admite, o la de la página del producto, que enlaza esa página.
  const labels = settings.documentLabels;
  const several = labels ? new RegExp(`^${escape(labels.several).replace(escape(DOCUMENT_NAME_MARK), '(.+)')}$`) : null;
  listOf(record.documents).forEach((document, i) => {
    const label = String(document.label ?? '');
    const named = several?.exec(label);
    const ok = (label === PRODUCT_PAGE_LABEL && document.url === record.source?.url)
      || (labels && label === labels.one)
      || (named && found(named[1]))
      || (settings.documentLabelsAsPublished === true && found(label));
    check(`el documento ${i + 1}`, document.label, Boolean(ok));
  });

  // El texto alternativo de la foto es el nombre, cortado.
  if (record.image) check('el texto alternativo de la foto', record.image.alt, typeof record.image.alt === 'string' && record.image.alt !== '' && name.startsWith(record.image.alt));
  return failures;
}
