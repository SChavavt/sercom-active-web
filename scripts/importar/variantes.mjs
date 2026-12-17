// Las variantes y los documentos de una ficha importada, tomados de la fila bajada (ya leída por el lector de la
// marca, si tiene uno). Es puro. Lo que se deja fuera se cuenta en el informe por campo y por regla, una vez, bajo la
// primera regla que lo detiene; y de cada campo, cuántos se leyeron y cuántos se escribieron. Una etiqueta que no se
// puede usar y que cambia por el código de la variante se cuenta aparte, en «etiqueta de variante»: la variante sí
// se escribe.
import { normalizeText } from '../../src/lib/text.mjs';
import { MAX_ID_LENGTH, MAX_VARIANT_LABEL_LENGTH, addressProblem } from '../../src/lib/catalog-policy.mjs';
import { addressFindings, registryFindings } from '../scan-dist.mjs';
import { DOCUMENT_NAME_MARK } from './ajustes.mjs';
import { DROP_VALUE_RULE, readLength, tallyIncluded, tallyText } from './contenido.mjs';
import { fixAddress, listOf, textOf } from './entrada.mjs';
import { PRODUCT_PAGE_LABEL } from './origen.mjs';
import { readText, slugOf, textProblems } from './texto.mjs';
import { formatCount } from '../../src/lib/pagination.mjs';

const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const BROKEN = 'caracteres rotos que no se pueden reparar';
/** La regla con que se cuentan las opciones de un producto con dos selectores o más (`oneSelector`). */
export const ONE_SELECTOR_RULE = 'opciones de dos selectores o más: sus combinaciones no se publican';

/**
 * Las variantes: cada una con su etiqueta como la publica el fabricante (o la del diccionario de la configuración), su
 * código cuando lo tiene y un id que sale del código (o de la etiqueta). Se dejan fuera: sin etiqueta y sin código; las
 * que la configuración marca como no ofrecidas; las de etiqueta que no se puede usar (más larga que el límite del
 * contrato o que no pasa una regla), salvo que la configuración diga que su código es su etiqueta; una etiqueta
 * repetida, salvo que quepa con su código entre paréntesis; un id repetido o más largo que el límite. Con `oneSelector`,
 * todas, si sus opciones son de dos selectores o más.
 * @returns {{ variants?: { id: string, label: string, manufacturerCode?: string }[], attributes: Set<string> }}
 *   `attributes`: los atributos que llevan las variantes escritas (con `normalizeText`)
 */
export function variantsOf(row, settings, context) {
  const FIELD = 'variante';
  const out = [];
  const attributes = new Set();
  const labels = new Set();
  const ids = new Set();
  const notOffered = listOf(settings.variantsNotOffered);
  const dictionary = settings.variantLabels ?? {};
  const usable = label => label !== '' && readLength(label) <= MAX_VARIANT_LABEL_LENGTH;
  let read = 0;
  // Con `oneSelector`, lo bajado son las opciones de cada selector de la página, no sus combinaciones: si hay dos
  // selectores o más (dos nombres de atributo), ninguna opción es una variante que se pueda ofrecer. Se cuentan todas.
  if (settings.oneSelector === true) {
    const options = listOf(row.variants).filter(isRecord);
    const selectors = new Set(options.flatMap(variant => Object.keys(isRecord(variant.attributes) ? variant.attributes : {}).map(name => normalizeText(readText(name).text)).filter(Boolean)));
    if (selectors.size > 1) {
      for (const variant of options) context.drop(FIELD, ONE_SELECTOR_RULE, readText(variant.label).text || readText(variant.code).text || JSON.stringify(variant.attributes ?? {}));
      tallyText(context.report, FIELD, { read: options.length, written: 0 });
      return { attributes };
    }
  }
  for (const variant of listOf(row.variants)) {
    if (!isRecord(variant)) continue;
    read += 1;
    // Cada variante se cuenta una vez: un código con caracteres rotos la deja fuera; una etiqueta así no se puede usar.
    const [labelRead, codeRead] = [readText(variant.label), readText(variant.code)];
    if (codeRead.broken) { context.drop(FIELD, 'código con caracteres rotos que no se pueden reparar', codeRead.before); continue; }
    const published = labelRead.broken ? '' : context.read(FIELD, variant.label);
    const code = context.read(FIELD, variant.code);
    const own = Object.entries(isRecord(variant.attributes) ? variant.attributes : {}).map(([name, value]) => [readText(name).text, readText(value).text]);
    const shown = published || code;
    const dropped = [published, ...own.map(([, value]) => value)].find(value => value && context.dropValues?.has(value));
    if (dropped) { context.drop(FIELD, DROP_VALUE_RULE, `${shown} (${dropped})`); continue; }
    if (!published && !code) {
      context.drop(FIELD, labelRead.broken ? BROKEN : 'sin etiqueta y sin código', labelRead.broken ? labelRead.before : JSON.stringify(variant.attributes ?? {}));
      continue;
    }
    const offered = notOffered.find(entry => own.some(([name, value]) => name === entry.attribute && value === entry.value));
    if (offered) { context.drop(FIELD, `no se ofrece (${offered.attribute}: ${offered.value})`, shown); continue; }
    const [codeProblem] = code ? textProblems(code, 'code', context.leaks) : [];
    if (codeProblem) { context.drop(FIELD, `código: ${codeProblem.rule}`, code); continue; }
    let label = Object.hasOwn(dictionary, published) ? dictionary[published] : published;
    // Por qué no se puede usar la etiqueta: se cuenta en la variante si se deja fuera, o en «etiqueta de variante» si
    // su código la reemplaza.
    const labelProblem = !label ? (labelRead.broken ? BROKEN : 'sin etiqueta')
      : context.problem(label) || (readLength(label) > MAX_VARIANT_LABEL_LENGTH ? `etiqueta de más de ${formatCount(MAX_VARIANT_LABEL_LENGTH)} caracteres` : '');
    if (labelProblem) {
      if (settings.codeAsLabel === true && code && usable(code)) {
        if (label || labelRead.broken) context.drop('etiqueta de variante', `${labelProblem}: se usa su código`, label || labelRead.before);
        label = code;
      } else { context.drop(FIELD, labelProblem, label || labelRead.before || shown); continue; }
    }
    if (labels.has(normalizeText(label))) {
      const withCode = code && label !== code ? `${label} (${code})` : '';
      if (withCode && usable(withCode) && !labels.has(normalizeText(withCode))) label = withCode;
      else { context.drop(FIELD, 'etiqueta repetida', label); continue; }
    }
    const id = slugOf(code || label);
    if (!id || ids.has(id)) { context.drop(FIELD, 'id vacío o repetido', label); continue; }
    if (id.length > MAX_ID_LENGTH) { context.drop(FIELD, `id de más de ${formatCount(MAX_ID_LENGTH)} caracteres`, label); continue; }
    labels.add(normalizeText(label));
    ids.add(id);
    out.push({ id, label, ...(code && { manufacturerCode: code }) });
    for (const [name, value] of own) if (name && value) attributes.add(normalizeText(name));
  }
  tallyText(context.report, FIELD, { read, written: out.length });
  return { ...(out.length && { variants: out }), attributes };
}

/** El nombre publicado de un documento, sin «.pdf»; sin nombre, el del archivo de su dirección. */
function documentName(label, url) {
  const strip = text => text.replace(/\.pdf$/i, '').trim();
  if (label) return strip(label);
  const file = url.replace(/[?#].*$/, '').split('/').filter(Boolean).pop() ?? '';
  return strip(file);
}

/**
 * Los documentos: cada documento bajado con una dirección `https` completa que el validador acepta, que no es un
 * recurso del registro de investigación y en la que el escaneo no encuentra nada; con la etiqueta que dice la
 * configuración (la de uno, o la de varios con el nombre publicado del documento) o la publicada si la configuración
 * las admite. Al final, la página del producto en el sitio del fabricante. Dos documentos nunca comparten etiqueta ni
 * dirección.
 * @returns {{ label: string, url: string }[] | undefined}
 */
export function documentsOf(row, settings, pageUrl, context) {
  const FIELD = 'documento';
  const accepted = [];
  const urls = new Set();
  const usable = url => {
    if (addressProblem(url) !== null) { context.drop(FIELD, 'dirección que el validador no acepta', url); return false; }
    if (registryFindings(url, context.leaks).urls.length) { context.drop(FIELD, 'dirección del registro de investigación', url); return false; }
    const [finding] = addressFindings(url, { skip: ['R-RULE-13'] });
    if (finding) context.drop(FIELD, `${finding.id}, ${finding.title}`, url);
    return !finding;
  };
  // Los documentos bajados y, al final, la página del producto.
  let read = 1;
  for (const document of listOf(row.documents)) {
    if (!isRecord(document)) continue;
    read += 1;
    const url = fixAddress(textOf(document.url).trim());
    if (!usable(url)) continue;
    if (urls.has(url)) { context.drop(FIELD, 'documento repetido', url); continue; }
    urls.add(url);
    // Una etiqueta publicada con caracteres rotos que no se reparan no se usa (el documento puede ir con la de la
    // configuración); no se cuenta aparte.
    accepted.push({ published: readText(document.label).broken ? '' : context.read(FIELD, document.label), url });
  }
  const labels = settings.documentLabels;
  const out = [];
  const taken = new Set();
  for (const { published, url } of accepted) {
    let label;
    if (labels && accepted.length === 1) label = labels.one;
    else if (labels) {
      const name = documentName(published, url);
      if (!name || !context.passes(FIELD, name)) { if (!name) context.drop(FIELD, 'sin nombre', url); continue; }
      label = labels.several.replace(DOCUMENT_NAME_MARK, name);
    } else if (settings.documentLabelsAsPublished === true) {
      if (!published) { context.drop(FIELD, 'sin etiqueta', url); continue; }
      if (!context.passes(FIELD, published)) continue;
      label = published;
    } else { context.drop(FIELD, 'la configuración no dice su etiqueta', url); continue; }
    if (taken.has(normalizeText(label))) { context.drop(FIELD, 'etiqueta repetida', label); continue; }
    taken.add(normalizeText(label));
    out.push({ label, url });
  }
  // La página del producto, al final, salvo que ya esté entre los documentos.
  if (urls.has(pageUrl)) context.drop(FIELD, 'la página del producto ya está entre los documentos', pageUrl);
  else if (usable(pageUrl)) {
    if (taken.has(normalizeText(PRODUCT_PAGE_LABEL))) context.drop(FIELD, 'etiqueta repetida', PRODUCT_PAGE_LABEL);
    else out.push({ label: PRODUCT_PAGE_LABEL, url: pageUrl });
  }
  tallyText(context.report, FIELD, { read, written: out.length });
  // La página del producto se cuenta entre los leídos: no es un documento bajado, la agrega el importador.
  tallyIncluded(context.report, FIELD, ['es la página del producto, que agrega el importador', 'son la página del producto, que agrega el importador'], 1);
  return out.length ? out : undefined;
}
