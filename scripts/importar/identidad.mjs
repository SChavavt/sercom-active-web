// Quién es un producto bajado: su código, sus categorías del sitio, su nombre y su id, y si una ficha escrita a mano ya
// lo tiene. Puro: recibe la fila (ya leída por el lector de la marca, si tiene uno), la configuración de la marca y lo
// que hay en el catálogo.
import { normalizeText } from '../../src/lib/text.mjs';
import { CATEGORY_OUT } from './ajustes.mjs';
import { listOf, pageAddress } from './entrada.mjs';
import { hasPageCode, isEnglish, modelKey, readText, slugOf, textProblems } from './texto.mjs';

/** Una entrada de un mapa de la configuración por código o por dirección (`productCategoryIds`, `productCategories`,
 * `names`, `nouns`). */
export function byCodeOrPage(map, model, url) {
  if (!map) return undefined;
  if (model !== undefined && Object.hasOwn(map, model)) return map[model];
  for (const [key, value] of Object.entries(map)) if (key.startsWith('https://') && pageAddress(key) === pageAddress(url)) return value;
  return undefined;
}

/**
 * El código del producto, según la configuración: el de su dirección (`modelByUrl`), el primero de `codes` con una
 * etiqueta de `modelLabels`, o el título (`titleIsModel`). Una marca sin códigos (`noModel`) no tiene.
 * @returns {{ model?: string, problem?: string }}
 */
export function modelOf(row, settings, url, leaks) {
  if (settings.noModel) return {};
  let raw;
  for (const [address, code] of Object.entries(settings.modelByUrl ?? {})) if (pageAddress(address) === pageAddress(url)) raw = code;
  if (raw === undefined) {
    for (const label of settings.modelLabels ?? []) {
      const code = listOf(row.codes).find(entry => entry?.label === label && readText(entry?.value).text);
      if (code) { raw = code.value; break; }
    }
  }
  if (raw === undefined && settings.titleIsModel) raw = row.title;
  const { text, broken } = readText(raw);
  if (broken) return { problem: 'el código lleva caracteres rotos que no se pueden reparar' };
  if (!text) return { problem: 'el fabricante no publica un código para este producto' };
  const problems = textProblems(text, 'code', leaks);
  if (problems.length) return { problem: `el código «${text}» no pasa las reglas del sitio: ${problems.map(found => found.rule).join('; ')}` };
  return { model: text };
}

/**
 * Las categorías del sitio de un producto, con la tabla de la marca. Cada nombre del fabricante da sus categorías, no
 * decide (null), saca al producto de las diez categorías («out») o no está en la tabla (se informa y no decide). Si un
 * nombre que da categorías está marcado `alone`, los demás nombres no agregan nada. Sin ningún nombre en la página,
 * valen las categorías del producto en la configuración (por código o por dirección) o las de toda la marca. Las
 * categorías de `productCategories` para ese producto ganan siempre: la página puede tener las suyas (el informe las
 * sigue contando) y el producto nunca queda fuera de las diez categorías.
 * @returns {{ ids: string[], noun?: string, out: string[], unlisted: string[], names: string[], fromSettings: boolean }}
 */
export function categoriesOf(row, settings, model, url) {
  const names = [...new Set(listOf(row.categories).map(name => readText(name).text).filter(Boolean))];
  const table = settings.categories ?? {};
  const own = byCodeOrPage(settings.productCategories, model, url);
  if (own !== undefined) {
    const { noun, unlisted } = categoriesOf(row, { ...settings, productCategories: undefined }, model, url);
    return { ids: [...own], ...(noun !== undefined && { noun }), out: [], unlisted, names, fromSettings: true };
  }
  if (!names.length) {
    const ids = byCodeOrPage(settings.productCategoryIds, model, url) ?? settings.defaultCategoryIds ?? [];
    return { ids: [...ids], out: [], unlisted: [], names, fromSettings: ids.length > 0 };
  }
  const ids = [];
  const alone = [];
  const out = [];
  const unlisted = [];
  let noun;
  let aloneNoun;
  for (const name of names) {
    if (!Object.hasOwn(table, name)) { unlisted.push(name); continue; }
    const entry = table[name];
    if (entry === null) continue;
    if (entry === CATEGORY_OUT) { out.push(name); continue; }
    const into = entry.alone ? alone : ids;
    for (const id of entry.categoryIds) if (!into.includes(id)) into.push(id);
    if (entry.alone) aloneNoun ??= entry.noun;
    else noun ??= entry.noun;
  }
  const chosen = alone.length ? alone : ids;
  return { ids: chosen, noun: alone.length ? aloneNoun : noun, out, unlisted, names, fromSettings: false };
}

/** ¿El texto lleva el código como palabras enteras, sin distinguir mayúsculas ni acentos? */
const containsCode = (text, code) => {
  const haystack = ` ${normalizeText(text).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const needle = normalizeText(code).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return needle !== '' && haystack.includes(` ${needle} `);
};

/**
 * El nombre del producto: el de la configuración para ese código o esa página (`names`, un texto de su página); el
 * sustantivo del producto en la configuración (`nouns`) o el de su categoría (`nameFrom: 'noun'`), seguido del
 * código; el que da el lector de la marca (`name` en la fila que devuelve, una línea de su página); o el título. Antes
 * del que da el lector o del título, el sustantivo de `nounsBeforeName` cuando la configuración lo da para el producto
 * (su nombre publicado no dice qué es). El de la configuración, el del lector y el título van seguidos del código cuando
 * hay uno y no lo llevan. Sin ™ ® ©; nada
 * más se toca y nunca se corta.
 * @returns {{ name?: string, base?: string, problem?: string, fromNoun?: boolean }}
 */
export function nameOf(row, settings, model, noun, url, leaks) {
  const explicit = byCodeOrPage(settings.names, model, url);
  const ownNoun = byCodeOrPage(settings.nouns, model, url);
  let base;
  let fromNoun = false;
  if (explicit !== undefined) base = readText(explicit).text;
  else if (ownNoun !== undefined && model !== undefined) {
    base = readText(ownNoun).text;
    fromNoun = true;
  } else if (settings.nameFrom === 'noun') {
    if (!noun) return { problem: 'ninguna de sus categorías tiene sustantivo en la configuración, y el nombre sale del sustantivo' };
    base = noun;
    fromNoun = true;
  } else if (row.name !== undefined) {
    // El nombre que da el lector de la marca (una línea de la página), seguido del código.
    const own = readText(row.name);
    if (own.broken) return { problem: 'el nombre que da el lector lleva caracteres rotos que no se pueden reparar' };
    base = own.text;
  } else {
    const title = readText(row.title);
    if (title.broken) return { problem: 'el título lleva caracteres rotos que no se pueden reparar' };
    base = title.text;
  }
  if (!base) return { problem: 'el fabricante no publica un nombre' };
  // Un nombre publicado que no dice qué es el producto: el sustantivo de la configuración va antes (`nounsBeforeName`).
  const before = explicit === undefined && !fromNoun ? byCodeOrPage(settings.nounsBeforeName, model, url) : undefined;
  if (before !== undefined) base = `${readText(before).text} ${base}`;
  const name = model !== undefined && (fromNoun || !containsCode(base, model)) ? `${base} ${model}` : base;
  if (hasPageCode(name)) return { problem: 'el nombre lleva código de la página' };
  const problems = textProblems(name, 'text', leaks);
  if (problems.length) return { problem: `el nombre «${name}» no pasa las reglas del sitio: ${problems.map(found => `${found.rule} («${found.found}»)`).join('; ')}` };
  if (isEnglish(name)) return { problem: `el nombre «${name}» está en inglés` };
  return { name, base, fromNoun };
}

/**
 * La otra marca del sitio que nombra un nombre: el nombre de una marca de src/data/brands.json que no es la del producto,
 * como palabra entera y escrito como lo escribe esa marca («3M», «MSA»), o ''. Un producto así se retiene: en el sitio
 * parecería de esa otra marca.
 * @param {string} name
 * @param {unknown[]} brands src/data/brands.json
 * @param {string} brandId la marca del producto
 */
export function otherBrandIn(name, brands, brandId) {
  for (const brand of listOf(brands)) {
    if (brand?.id === brandId || typeof brand?.name !== 'string' || !brand.name) continue;
    const escaped = brand.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(String(name ?? ''))) return brand.name;
  }
  return '';
}

/** El id de una ficha: la marca y el código, o la marca y el nombre si no hay código. */
export const idOf = (brandId, model, name) => {
  const slug = slugOf(model ?? name);
  return slug ? `${brandId}-${slug}` : '';
};

/**
 * ¿Una ficha escrita a mano ya tiene este producto? Por su marca y su código (comparados como el catálogo compara
 * modelos), por su página (`source.url`: la misma dirección sin fragmento ni diagonal final, o la misma página según el
 * módulo de la marca), por su id o por su nombre. La ficha escrita a mano siempre gana.
 * @param {{ products: any[] }} handWritten catalog.json
 * @returns {string | null} el motivo, con la ficha que lo reclama
 */
export function claimOf(handWritten, { brandId, model, url, id, name }, pageKey) {
  const samePage = (a, b) => pageAddress(a) === pageAddress(b) || (typeof pageKey === 'function' && pageKey(a) !== undefined && pageKey(a) === pageKey(b));
  for (const product of listOf(handWritten?.products)) {
    if (!product || typeof product !== 'object') continue;
    if (model !== undefined && product.brandId === brandId && typeof product.model === 'string' && modelKey(product.model) === modelKey(model)) return `ya está escrito a mano (${product.id}): el mismo código`;
    if (typeof product.source?.url === 'string' && url && samePage(product.source.url, url)) return `ya está escrito a mano (${product.id}): la misma página`;
    if (product.id === id) return `ya está escrito a mano (${product.id}): el mismo id`;
    if (name && typeof product.name === 'string' && normalizeText(product.name) === normalizeText(name)) return `ya está escrito a mano (${product.id}): el mismo nombre`;
  }
  return null;
}
