// Las variantes y los documentos de una ficha importada, tomados de la fila bajada (ya leída por el lector de la
// marca, si tiene uno). Es puro. Lo que se deja fuera se cuenta en el informe por campo y por regla.
import { normalizeText } from '../../src/lib/text.mjs';
import { MAX_ID_LENGTH, MAX_VARIANT_LABEL_LENGTH, addressProblem } from '../../src/lib/catalog-policy.mjs';
import { addressFindings, registryFindings } from '../scan-dist.mjs';
import { DOCUMENT_NAME_MARK } from './ajustes.mjs';
import { readLength } from './contenido.mjs';
import { fixAddress, listOf, textOf } from './entrada.mjs';
import { PRODUCT_PAGE_LABEL } from './origen.mjs';
import { slugOf, textProblems } from './texto.mjs';

const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Las variantes: cada una con su etiqueta como la publica el fabricante (o la del diccionario de la configuración), su
 * código cuando lo tiene y un id que sale del código (o de la etiqueta). Se dejan fuera: sin etiqueta y sin código; las
 * que la configuración marca como no ofrecidas; las de etiqueta que no se puede usar (más larga que el límite del
 * contrato o que no pasa una regla), salvo que la configuración diga que su código es su etiqueta; una etiqueta
 * repetida, salvo que quepa con su código entre paréntesis; un id repetido o más largo que el límite.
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
  for (const variant of listOf(row.variants)) {
    if (!isRecord(variant)) continue;
    const published = context.read(FIELD, variant.label);
    const code = context.read(FIELD, variant.code);
    const own = Object.entries(isRecord(variant.attributes) ? variant.attributes : {}).map(([name, value]) => [context.read(FIELD, name), context.read(FIELD, value)]);
    const shown = published || code;
    if (!published && !code) { context.drop(FIELD, 'sin etiqueta y sin código', JSON.stringify(variant.attributes ?? {})); continue; }
    const offered = notOffered.find(entry => own.some(([name, value]) => name === entry.attribute && value === entry.value));
    if (offered) { context.drop(FIELD, `no se ofrece (${offered.attribute}: ${offered.value})`, shown); continue; }
    if (code && textProblems(code, 'code', context.leaks).length) {
      for (const problem of textProblems(code, 'code', context.leaks)) context.drop(FIELD, `código: ${problem.rule}`, code);
      continue;
    }
    // La etiqueta que no se puede usar ya quedó contada bajo su regla.
    let label = Object.hasOwn(dictionary, published) ? dictionary[published] : published;
    if (label && readLength(label) > MAX_VARIANT_LABEL_LENGTH) { context.drop(FIELD, `etiqueta de más de ${MAX_VARIANT_LABEL_LENGTH} caracteres`, label); label = ''; }
    else if (label && !context.passes(FIELD, label)) label = '';
    if (!label) {
      if (settings.codeAsLabel === true && code && usable(code)) label = code;
      else { if (!published) context.drop(FIELD, 'sin etiqueta', shown); continue; }
    }
    if (labels.has(normalizeText(label))) {
      const withCode = code && label !== code ? `${label} (${code})` : '';
      if (withCode && usable(withCode) && !labels.has(normalizeText(withCode))) label = withCode;
      else { context.drop(FIELD, 'etiqueta repetida', label); continue; }
    }
    const id = slugOf(code || label);
    if (!id || ids.has(id)) { context.drop(FIELD, 'id vacío o repetido', label); continue; }
    if (id.length > MAX_ID_LENGTH) { context.drop(FIELD, `id de más de ${MAX_ID_LENGTH} caracteres`, label); continue; }
    labels.add(normalizeText(label));
    ids.add(id);
    out.push({ id, label, ...(code && { manufacturerCode: code }) });
    for (const [name, value] of own) if (name && value) attributes.add(normalizeText(name));
  }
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
    const findings = addressFindings(url, { skip: ['R-RULE-13'] });
    for (const finding of findings) context.drop(FIELD, `${finding.id}, ${finding.title}`, url);
    return findings.length === 0;
  };
  for (const document of listOf(row.documents)) {
    if (!isRecord(document)) continue;
    const url = fixAddress(textOf(document.url).trim());
    if (!usable(url)) continue;
    if (urls.has(url)) { context.drop(FIELD, 'documento repetido', url); continue; }
    urls.add(url);
    accepted.push({ published: context.read(FIELD, document.label), url });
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
  // La página del producto, al final.
  if (!urls.has(pageUrl) && usable(pageUrl) && !taken.has(normalizeText(PRODUCT_PAGE_LABEL))) out.push({ label: PRODUCT_PAGE_LABEL, url: pageUrl });
  return out.length ? out : undefined;
}
