// La transformación de las filas bajadas de una marca en fichas importadas del sitio. Es pura: recibe las filas, el
// módulo de la marca y lo que ya hay en el catálogo, y devuelve las fichas, el informe y las fotos que hay que
// convertir. Leer la carpeta, convertir las fotos y escribir los archivos lo hace la orden
// (scripts/importar-catalogo.mjs).
//
// Las tres leyes del importador (docs/importar-un-catalogo.md):
//   1. nada se inventa y nada se reescribe: un texto del fabricante entra como lo publicó o no entra;
//   2. lo bajado se revisa antes de confiar en ello (auditoria.mjs), y la importación se detiene si se ve mal leído;
//   3. el programa prueba, de cada texto que escribe, que está en la página bajada (origen.mjs), y se detiene si no.
//
// Una fila termina de una de estas formas:
//   - escrita: una ficha;
//   - omitida: una ficha escrita a mano ya tiene ese producto, o la configuración dice que la página no es un producto;
//   - fuera de las diez categorías del sitio: no se importa por ahora (no es un error y nadie tiene que hacer nada);
//   - fuera por decisión de quien dirige el proyecto: el lector de la marca la deja fuera con su motivo
//     (`outByDecision`); tampoco es un error, ni una retenida: ya se decidió;
//   - retenida: algo impide escribirla y alguien tiene que decidir (corregir la configuración o aceptar que no entra),
//     también una ficha nueva que no lleva foto, descripción, características ni especificaciones (`hasProductData`:
//     la orden la retiene después de convertir las fotos, cuando ya sabe cuáles tienen);
//   - sin leer: la página no respondió 200, o es de otra marca del mismo sitio (`only`).
// Una ficha que ya estaba en el archivo de la marca y que esta vez no sale (el producto ya no está en lo bajado, o esta
// vez quedó retenido, también cuando el validador del catálogo rechaza su versión de esta vez) se conserva tal como
// estaba: una descarga fallida, vacía o rechazada nunca borra un producto. Por lo mismo, una ficha de antes cuya página
// esta vez no trae foto, descripción, características ni especificaciones no se retiene: la orden conserva la de antes,
// con su foto, y el informe la cuenta entre las conservadas (`EMPTY_DOWNLOAD`); si la foto que la página publica es
// de relleno (`placeholderPhotos`), la de antes se conserva sin foto. Y una ficha de esta vez que iba a quitar una de
// antes (la de su misma página con otro código, o la de otra página con su mismo nombre) y que no se escribe (el
// validador la rechaza o su página no trae datos) no quita nada: la de antes se conserva (`restoreDisplaced`).
// `withoutPhoto` quita la foto también de una ficha conservada: nunca quita el producto.
import { normalizeText } from '../../src/lib/text.mjs';
import { IMPORTED_FOLDER } from '../../src/lib/catalog-merge.mjs';
import { MAX_ID_LENGTH, validateCatalog } from '../../src/lib/catalog-policy.mjs';
import { registryLeaks } from '../scan-dist.mjs';
import { answered, fixAddress, listOf, pageAddress, rowName, textOf } from './entrada.mjs';
import { byCodeOrPage, categoriesOf, claimOf, idOf, modelOf, nameOf, otherBrandIn } from './identidad.mjs';
import { COMPOSITION_RULE, brokenTextsFor, characteristicsOf, compositionClaim, descriptionOf, dropText, englishPage, englishTextsFor, noteComposition, noteRepair, otherModelsOf, pageSentences, specificationsOf, standardsOf, textChecksum, textContext, valuesToDrop } from './contenido.mjs';
import { checkPhotoPages, photoJobFor, photoTakenDown, PLACEHOLDER_REASON, unusedMainPhotos, unusedWithoutPhoto, WITHOUT_PHOTO_REASON, withoutPhoto } from './fotos.mjs';
import { pageLines, proveOrigin, siblingTexts } from './origen.mjs';
import { documentsOf, variantsOf } from './variantes.mjs';
import { modelKey, readText } from './texto.mjs';
import { formatCount } from '../../src/lib/pagination.mjs';

/** Quién aprueba una ficha importada: un papel, nunca el nombre de una persona (el repositorio es público). */
export const APPROVER = 'Propietario del proyecto';
/** La proporción de las fichas de antes por debajo de la cual una importación parece incompleta. */
export const MIN_PRODUCED_SHARE = 0.8;
/** Las claves de una ficha importada, en el orden en que se escriben. */
export const RECORD_KEYS = Object.freeze(['id', 'brandId', 'model', 'name', 'categoryIds', 'status', 'description', 'characteristics', 'saleUnit',
  'specifications', 'standards', 'variants', 'documents', 'image', 'source', 'approval']);

/** Por qué se retiene una ficha nueva sin foto, sin descripción, sin características y sin especificaciones. */
export const NO_PRODUCT_DATA = 'la página no publica datos del producto';
/** Por qué se conserva la ficha de antes de un producto cuya página esta vez no trae ninguno de esos cuatro datos. */
export const EMPTY_DOWNLOAD = 'la descarga no trajo datos del producto';
/** Por qué se conserva la ficha de antes de un producto que ya no está en lo bajado. */
export const KEPT_GONE = 'ya no aparece en lo bajado';
/** Por qué se conserva la ficha de antes de un producto cuya página se leyó y esta vez quedó retenido. */
export const KEPT_HELD = 'su página se leyó y esta vez quedó retenida: el motivo está entre las retenidas';
/** Cómo empieza el motivo de una ficha de esta vez que el validador del catálogo rechaza (le sigue su mensaje). */
export const REJECTED = 'el validador del catálogo la rechaza';
/** Por qué se conserva la ficha de antes de un producto cuya versión de esta vez rechaza el validador del catálogo. */
export const KEPT_REJECTED = 'el validador del catálogo rechaza su versión de esta vez: el motivo está entre las retenidas';
/**
 * ¿La ficha lleva algo del producto además de su nombre: una foto, una descripción, características o especificaciones?
 * Una ficha nueva que no lleva ninguna de las cuatro se retiene (`NO_PRODUCT_DATA`): su página en el sitio diría solo un
 * nombre. Una que ya estaba en el archivo de la marca conserva su versión de antes (`EMPTY_DOWNLOAD`). Las normas, las
 * variantes y los documentos solos no cuentan; la foto que la página publica y `withoutPhoto` quita, sí (la orden lo
 * sabe por `takenDown`).
 */
export const hasProductData = record => Boolean(record?.image || record?.description || listOf(record?.characteristics).length || listOf(record?.specifications).length);

/** Una ficha con sus claves en el orden de `RECORD_KEYS` (las que no conoce, al final, para que el validador las vea). */
export function ordered(record) {
  const out = {};
  for (const key of RECORD_KEYS) if (record[key] !== undefined) out[key] = record[key];
  for (const key of Object.keys(record)) if (!(key in out)) out[key] = record[key];
  return out;
}

/** El informe vacío de una marca: lo llenan la transformación y la orden. */
export function emptyReport(brand) {
  return {
    brandId: brand.id, brandName: brand.name, pagesRead: 0, written: 0,
    failedPages: [], otherBrand: [], omitted: [], out: [], held: [], kept: [], replaced: [], retired: [], retiredWithoutRecord: [],
    outByDecision: [], notices: [], dropped: new Map(), tally: new Map(), repairs: [], categories: new Map(), unlistedCategories: new Map(), blocks: null,
    shared: { photos: [], documents: [] },
  };
}

/** La fecha (AAAA-MM-DD) de `fetchedAt`, o '' si no es una fecha. */
const dateOf = value => {
  const date = textOf(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date ? date : '';
};

/**
 * La unidad de venta de un producto: la de la configuración para sus categorías, solo si todas sus categorías están en
 * la tabla y dan la misma unidad. Nunca se adivina.
 */
function saleUnitOf(ids, saleUnits) {
  if (!saleUnits || !ids.length || !ids.every(id => Object.hasOwn(saleUnits, id))) return undefined;
  const units = new Set(ids.map(id => saleUnits[id]));
  return units.size === 1 ? [...units][0] : undefined;
}

/** ¿La configuración retira esta ficha (`retired`), por su id o por su código? */
export function retiredBy(settings) {
  const models = new Set(listOf(settings?.retired).filter(entry => entry.model !== undefined).map(entry => modelKey(entry.model)));
  const ids = new Set(listOf(settings?.retired).filter(entry => entry.id !== undefined).map(entry => entry.id));
  return record => ids.has(record.id) || (record.model !== undefined && models.has(modelKey(record.model)));
}

/**
 * Una ficha de antes que se conserva queda como estaba, salvo lo que la configuración decide de ella: retirada (sin
 * foto), o sin la foto que `withoutPhoto` quita (contada en el informe); la ficha queda.
 */
export function keptVersion(previous, settings, report) {
  const record = { ...previous };
  if (retiredBy(settings)(record)) {
    record.status = 'retired';
    delete record.image;
  }
  if (record.image && withoutPhoto(record, settings)) {
    delete record.image;
    dropText(report, 'foto', WITHOUT_PHOTO_REASON, textOf(record.source?.url));
  }
  return record;
}

/**
 * Las fichas de antes que la ficha `id` de esta vez iba a quitar, de vuelta, porque esa ficha no se escribe (el
 * validador del catálogo la rechaza, o su página no trae datos del producto): nada las reemplaza, así que se conservan
 * (`keptVersion`) y salen de las reemplazadas o de las retenidas. La de su misma página con otro código se cuenta con el
 * motivo de la ficha de esta vez (`reason`) y, si la foto que esa página publica esta vez es de relleno (`filler`),
 * queda sin foto; la de otra página con su mismo nombre, con el motivo que tendría sin ella (ya no aparece en lo
 * bajado, su página quedó retenida o no respondió 200).
 * @param {Map<string, { previous: any, entry: any, samePage: boolean, failed?: any, reason?: string }[]>} displaced
 *   lo que devuelve `transformRows`
 * @returns {any[]} las fichas conservadas
 */
export function restoreDisplaced(displaced, id, { report, settings, reason, filler = false }) {
  const restored = [];
  for (const item of displaced.get(id) ?? []) {
    const list = item.samePage ? report.replaced : report.held;
    if (list.includes(item.entry)) list.splice(list.indexOf(item.entry), 1);
    const record = keptVersion(item.previous, settings, report);
    // La foto de relleno de su página ya se contó entre lo dejado fuera.
    if (item.samePage && filler && record.image) delete record.image;
    restored.push(record);
    const url = textOf(record.source?.url);
    if (item.failed) item.failed.kept = record.id;
    else report.kept.push({ id: record.id, name: record.name, url, reason: item.samePage ? reason : item.reason });
  }
  displaced.delete(id);
  return restored;
}

/**
 * Transforma las filas de una marca.
 * @param {{
 *   brand: { id: string, name: string },
 *   rows: Record<string, any>[],
 *   module: { settings: Record<string, any>, reader?: (row: any) => any, pageKey?: (url: string) => string | undefined },
 *   handWritten: { categories: any[], products: any[] },
 *   otherFiles?: { file: string, data: any }[],
 *   existing?: { products: any[] } | null,
 *   registry: unknown, brands: unknown[],
 *   notices?: any[],
 *   acceptDrop?: boolean,
 * }} input
 * @returns {{ stops: string[], records: any[], photoJobs: any[], takenDown: string[], fillers: string[], displaced: Map<string, any[]>, report: ReturnType<typeof emptyReport> }}
 *   `takenDown`: las fichas cuya página publica una foto que `withoutPhoto` quita; `fillers`: las fichas cuya foto
 *   principal es de relleno por su dirección o por el sha256 que la descarga declara (la orden agrega las que lo son por
 *   el sha256 de los bytes del archivo); `displaced`: por el id de cada ficha de esta vez, las fichas de antes que quita
 *   (`restoreDisplaced` las devuelve si al final no se escribe).
 */
export function transformRows({ brand, rows, module, handWritten, otherFiles = [], existing = null, registry, brands, notices = [], acceptDrop = false }) {
  const { settings } = module;
  const brandId = brand.id;
  const report = emptyReport(brand);
  report.notices = notices;
  const stops = [];
  const leaks = registryLeaks(registry, brands);
  const isRetired = retiredBy(settings);
  /** Los códigos de lo bajado de la marca: una descripción o una característica que nombra otro deja de usarse. */
  const otherModels = otherModelsOf(rows, settings);
  /** Las páginas que esta vez se dejaron fuera a propósito: lo que había de ellas no se conserva. */
  const deliberatelyOut = new Set();

  const candidates = [];
  /** Las huellas de las líneas y de las frases de cada página leída, con su código: para ver si cada entrada de `brokenTexts` sigue en lo bajado. */
  const pageChecksums = [];
  /** Las páginas leídas esta vez: una ficha de antes cuya página se leyó y no salió quedó retenida. */
  const readPages = new Set();
  for (const raw of rows) {
    const url = fixAddress(raw.url);
    const title = readText(raw.title).text || readText(raw.title).before || textOf(raw.url);
    const entry = reason => ({ title, url, reason });
    if (!answered(raw)) { report.failedPages.push({ title: rowName(raw), url, status: raw.status }); continue; }
    if (settings.only && !raw[settings.only]) { report.otherBrand.push(entry('de otra marca del mismo sitio')); deliberatelyOut.add(pageAddress(url)); continue; }
    report.pagesRead += 1;
    readPages.add(pageAddress(url));

    // El lector de la marca recibe una copia: la fila bajada queda intacta para la prueba de origen. Solo el lector da
    // un nombre (`name`) o deja una página fuera por una decisión (`outByDecision`): esas claves de la fila bajada no se
    // leen.
    let row = structuredClone(raw);
    delete row.name;
    delete row.outByDecision;
    if (module.reader) {
      row = module.reader(row);
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        stops.push(`El lector de ${brandId} no devolvió una fila para ${url}; es un defecto del lector de la marca.`);
        continue;
      }
    }
    const skip = listOf(settings.skip).find(item => (item.url && pageAddress(item.url) === pageAddress(url)));
    if (skip) { report.omitted.push(entry(`la configuración la deja fuera: ${skip.reason}`)); deliberatelyOut.add(pageAddress(url)); continue; }

    const { model, problem: modelProblem } = modelOf(row, settings, url, leaks);
    pageChecksums.push({ model, url, checksums: new Set([...pageLines(raw), ...pageSentences(raw, settings)].map(textChecksum)) });
    const byModel = model !== undefined && listOf(settings.skip).find(item => item.model !== undefined && modelKey(item.model) === modelKey(model));
    if (byModel) { report.omitted.push(entry(`la configuración la deja fuera: ${byModel.reason}`)); deliberatelyOut.add(pageAddress(url)); continue; }
    // Un producto que la configuración retiene: no se importa, se lista entre los retenidos y su ficha de antes no se
    // conserva (no se publica mientras alguien no decida).
    const hold = listOf(settings.hold).find(item => (item.url !== undefined ? pageAddress(item.url) === pageAddress(url) : model !== undefined && modelKey(item.model) === modelKey(model)));
    if (hold) { report.held.push(entry(`la configuración lo retiene: ${hold.reason}`)); deliberatelyOut.add(pageAddress(url)); continue; }
    const categories = categoriesOf(row, settings, model, url);
    for (const name of categories.names) {
      const table = settings.categories ?? {};
      const action = !Object.hasOwn(table, name) ? null : table[name] === null ? 'no decide' : table[name] === 'out' ? 'fuera de las diez categorías'
        : `${table[name].categoryIds.join(', ')}${table[name].alone ? ' (sola)' : ''}${table[name].noun ? `, sustantivo «${table[name].noun}»` : ''}`;
      if (action === null) report.unlistedCategories.set(name, (report.unlistedCategories.get(name) ?? 0) + 1);
      else {
        const seen = report.categories.get(name) ?? { action, count: 0 };
        seen.count += 1;
        report.categories.set(name, seen);
      }
    }
    const named = nameOf(row, settings, model, categories.noun, url, leaks);
    const id = model !== undefined || named.name ? idOf(brandId, model, named.name) : '';
    const claim = claimOf(handWritten, { brandId, model, url, id, name: named.name }, module.pageKey);
    if (claim) { report.omitted.push(entry(claim)); deliberatelyOut.add(pageAddress(url)); continue; }
    if (!categories.ids.length && categories.out.length) {
      report.out.push({ title, url, categories: categories.out });
      deliberatelyOut.add(pageAddress(url));
      continue;
    }
    // Una página que el lector deja fuera por una decisión de quien dirige el proyecto: el informe la cuenta aparte, con
    // su motivo, y lo que había de ella no se conserva.
    if (row.outByDecision) {
      report.outByDecision.push(entry(String(row.outByDecision)));
      deliberatelyOut.add(pageAddress(url));
      continue;
    }
    const held = reason => {
      report.held.push(entry(reason));
      // Un nombre que se retiene por un «100 %» que no es la composición de la lista: el informe lo lista por código.
      if (reason.includes(COMPOSITION_RULE) && compositionClaim(title)) noteComposition(report, { code: model, title, url, field: 'nombre (retenido)', text: title });
    };
    if (row.leftOut) { held(String(row.leftOut)); continue; }
    if (modelProblem) { held(modelProblem); continue; }
    // Sin categoría del sitio, el motivo dice también lo que impide el nombre: quien decide ve los dos de una vez.
    if (!categories.ids.length) {
      held(`sin categoría del sitio (${categories.names.length ? `sus categorías del fabricante: ${categories.names.join(', ')}` : 'la página no tiene categorías'})${named.problem ? `; y ${named.problem}` : ''}`);
      continue;
    }
    if (named.problem) { held(named.problem); continue; }
    const otherBrand = otherBrandIn(named.name, brands, brandId);
    if (otherBrand) { held(`el nombre «${named.name}» nombra otra marca del sitio («${otherBrand}»)`); continue; }
    if (!id) { held('el código y el nombre no dan un id'); continue; }
    if (id.length > MAX_ID_LENGTH) { held(`el id «${id}» tiene ${formatCount(id.length)} caracteres y el máximo es ${formatCount(MAX_ID_LENGTH)}`); continue; }
    const checkedOn = dateOf(raw.fetchedAt);
    if (!checkedOn) { held('la fila no dice cuándo se bajó la página (fetchedAt)'); continue; }

    const record = {
      id, brandId, ...(model !== undefined && { model }), name: named.name, categoryIds: categories.ids, status: 'approved',
      ...(saleUnitOf(categories.ids, settings.saleUnits) && { saleUnit: saleUnitOf(categories.ids, settings.saleUnits) }),
      source: { url, checkedOn }, approval: { by: APPROVER, on: settings.approvedOn, supplyConfirmed: true },
    };
    candidates.push({ record, raw, row, title, url, nameBase: named });
  }

  // Una entrada de `brokenTexts` cuya huella no está en ninguna línea ni en ninguna frase de las páginas de sus productos
  // en lo bajado: la página cambió y la entrada ya no deja fuera nada. El informe la nombra para que alguien revise el ajuste.
  for (const entry of listOf(settings.brokenTexts)) {
    const products = listOf(entry?.products).map(String);
    const mine = page => products.some(product => (product.startsWith('https://') ? pageAddress(product) === pageAddress(page.url) : page.model !== undefined && modelKey(product) === modelKey(page.model)));
    if (!pageChecksums.some(page => mine(page) && page.checksums.has(entry?.sha256))) {
      (report.unusedBrokenTexts ??= []).push({ sha256: String(entry?.sha256), products, reason: String(entry?.reason ?? '') });
    }
  }

  // Dos productos de la carpeta con el mismo id o el mismo nombre: los dos se retienen.
  const count = (key) => candidates.reduce((map, candidate) => map.set(key(candidate), (map.get(key(candidate)) ?? 0) + 1), new Map());
  const ids = count(candidate => candidate.record.id);
  const names = count(candidate => normalizeText(candidate.record.name));
  // Lo que ya está en el catálogo: los archivos de las otras marcas.
  const elsewhere = new Map();
  for (const { file, data } of otherFiles) {
    for (const product of listOf(data?.products)) {
      if (typeof product?.id === 'string') elsewhere.set(`id\u0000${product.id}`, `${product.id} de ${file.split('/').pop()}`);
      if (typeof product?.name === 'string') elsewhere.set(`name\u0000${normalizeText(product.name)}`, `${product.id} de ${file.split('/').pop()}`);
    }
  }
  const produced = [];
  for (const candidate of candidates) {
    const { record } = candidate;
    const held = reason => report.held.push({ title: candidate.title, url: candidate.url, reason });
    if (ids.get(record.id) > 1) { held(`otro producto de lo bajado da el mismo id (${record.id})`); continue; }
    if (names.get(normalizeText(record.name)) > 1) { held(`otro producto de lo bajado tiene el mismo nombre («${record.name}»)`); continue; }
    if (elsewhere.has(`id\u0000${record.id}`)) { held(`el id ${record.id} ya lo tiene ${elsewhere.get(`id\u0000${record.id}`)}`); continue; }
    if (elsewhere.has(`name\u0000${normalizeText(record.name)}`)) { held(`el nombre «${record.name}» ya lo tiene ${elsewhere.get(`name\u0000${normalizeText(record.name)}`)}`); continue; }
    produced.push(candidate);
  }

  // Lo que había en el archivo de la marca y esta vez no sale: se conserva, salvo lo que esta vez se dejó fuera a
  // propósito (una ficha escrita a mano lo tiene, la configuración dice que no es un producto, quedó fuera de las diez
  // categorías o es de otra marca del sitio). Una página da un solo producto: si su página dio esta vez otra ficha (el
  // código cambió), la de antes se reemplaza y el informe lo dice. Y una ficha es de una sola página: si una ficha nueva
  // tiene el id de una de antes que venía de otra página, la orden se detiene y nombra las dos (nada se pierde callado).
  // Cada ficha de antes que se quita por una de esta vez queda anotada en `displaced`: si esa ficha al final no se
  // escribe, la de antes vuelve (`restoreDisplaced`).
  const producedIds = new Set(produced.map(candidate => candidate.record.id));
  const producedById = new Map(produced.map(candidate => [candidate.record.id, candidate.record]));
  const samePage = (a, b) => pageAddress(a) === pageAddress(b) || (typeof module.pageKey === 'function' && module.pageKey(a) !== undefined && module.pageKey(a) === module.pageKey(b));
  const producedNames = new Map(produced.map(candidate => [normalizeText(candidate.record.name), candidate.record.id]));
  const producedPages = new Map(produced.map(candidate => [pageAddress(candidate.record.source.url), candidate.record.id]));
  // Una ficha conservada cuya página no respondió se dice solo con esa página (y que se conserva su ficha).
  const failedByPage = new Map(report.failedPages.map(page => [pageAddress(page.url), page]));
  const displaced = new Map();
  const displace = (id, item) => displaced.set(id, [...(displaced.get(id) ?? []), item]);
  const kept = [];
  for (const previous of listOf(existing?.products)) {
    if (!previous || typeof previous !== 'object') continue;
    const previousUrl = textOf(previous.source?.url);
    if (producedIds.has(previous.id)) {
      const now = textOf(producedById.get(previous.id).source?.url);
      if (!samePage(now, previousUrl)) {
        stops.push(`La ficha ${previous.id} es de una página y esta vez la da otra: la de antes viene de ${previousUrl} y la de esta vez, de ${now}. Una ficha no pasa de una página a otra sin que alguien lo vea: revisa el código de las dos páginas en lo bajado y en modelByUrl de la configuración. Si es el mismo producto en otra dirección, quita la ficha de antes de src/data/${IMPORTED_FOLDER}/${brandId}.json y vuelve a correr la orden.`);
      }
      continue;
    }
    const claim = claimOf(handWritten, { brandId, model: previous.model, url: previousUrl, id: previous.id, name: previous.name }, module.pageKey);
    if (claim) { report.omitted.push({ title: previous.name, url: previousUrl, reason: `${claim}; la ficha importada de antes se quita` }); continue; }
    if (deliberatelyOut.has(pageAddress(previousUrl))) continue;
    if (producedPages.has(pageAddress(previousUrl))) {
      const entry = { id: previous.id, by: producedPages.get(pageAddress(previousUrl)), url: previousUrl };
      report.replaced.push(entry);
      displace(entry.by, { previous, entry, samePage: true });
      continue;
    }
    if (producedNames.has(normalizeText(previous.name))) {
      const entry = { title: previous.name, url: previousUrl, reason: `la ficha de antes (${previous.id}) tiene el nombre de un producto de esta vez; se quita la de antes` };
      report.held.push(entry);
      const failed = failedByPage.get(pageAddress(previousUrl));
      displace(producedNames.get(normalizeText(previous.name)), { previous, entry, samePage: false, ...(failed ? { failed } : { reason: readPages.has(pageAddress(previousUrl)) ? KEPT_HELD : KEPT_GONE }) });
      continue;
    }
    kept.push(previous);
  }
  // Una ficha conservada gana su id y su nombre: un producto nuevo que los repite se retiene.
  const keptIds = new Set(kept.map(previous => previous.id));
  const keptNames = new Set(kept.map(previous => normalizeText(previous.name)));

  const records = [];
  const photoJobs = [];
  /** La fila bajada de cada ficha nueva, para la prueba de origen. */
  const rawById = new Map();
  /** La fila de cada ficha nueva como la dejó el lector de la marca. */
  const rowById = new Map();
  for (const candidate of produced) {
    const record = { ...candidate.record };
    if (keptIds.has(record.id) || keptNames.has(normalizeText(record.name))) {
      report.held.push({ title: candidate.title, url: candidate.url, reason: 'una ficha de antes que se conserva tiene su id o su nombre' });
      continue;
    }
    // El texto: lo que el fabricante publica y pasa, o nada.
    const context = textContext({ report, leaks, title: candidate.title, url: candidate.url, code: record.model, dropValues: valuesToDrop(settings, record.model, candidate.url),
      brokenTexts: brokenTextsFor(settings, record.model, candidate.url), englishTexts: englishTextsFor(settings, record.model, candidate.url),
      english: settings.englishPages === true && englishPage(candidate.raw),
      otherModel: otherModels(candidate.raw, record.model) });
    const title = readText(candidate.row.name ?? candidate.row.title);
    if (title.repaired && !candidate.nameBase.fromNoun) noteRepair(report, { field: 'nombre', title: candidate.title, url: candidate.url, before: title.before, after: title.text });
    const description = descriptionOf(candidate.row, settings, context);
    const characteristics = characteristicsOf(candidate.row, settings, description, context);
    const { variants, attributes } = variantsOf(candidate.row, settings, context);
    const { specifications, norms } = specificationsOf(candidate.row, settings, attributes, context);
    const standards = standardsOf(candidate.row, norms, candidate.url, context);
    const documents = documentsOf(candidate.row, settings, candidate.url, context);
    Object.assign(record, {
      ...(description && { description }), ...(characteristics && { characteristics }),
      ...(specifications && { specifications }), ...(standards && { standards }),
      ...(variants && { variants }), ...(documents && { documents }),
    });
    if (isRetired(record)) record.status = 'retired';
    records.push(record);
    rawById.set(record.id, candidate.raw);
    rowById.set(record.id, candidate.row);
  }
  // Una entrada de `englishTexts` que esta vez no dejó fuera ningún texto: la página cambió, o el producto no se
  // escribió. El informe la nombra para que alguien revise el ajuste.
  const usedEnglish = new Set(listOf(report.englishTextsUsed));
  delete report.englishTextsUsed;
  for (const entry of listOf(settings.englishTexts)) {
    if (!usedEnglish.has(entry?.sha256)) (report.unusedEnglishTexts ??= []).push({ sha256: String(entry?.sha256), products: listOf(entry?.products).map(String), reason: String(entry?.reason ?? '') });
  }
  const asKept = previous => keptVersion(previous, settings, report);
  for (const previous of kept) {
    const record = asKept(previous);
    records.push(record);
    const url = textOf(record.source?.url);
    const failed = failedByPage.get(pageAddress(url));
    if (failed) failed.kept = record.id;
    else report.kept.push({ id: record.id, name: record.name, url, reason: readPages.has(pageAddress(url)) ? KEPT_HELD : KEPT_GONE });
  }
  // Una entrada de `withoutPhoto` que no nombra ninguna página leída ni ninguna ficha de antes: mal escrita, o el
  // producto ya no está. El informe y la consola la nombran.
  const named = [...pageChecksums.map(page => ({ model: page.model, url: page.url })),
    ...listOf(existing?.products).filter(previous => previous && typeof previous === 'object').map(previous => ({ model: previous.model, url: textOf(previous.source?.url) }))];
  const unusedTakedowns = unusedWithoutPhoto(settings, named);
  if (unusedTakedowns.length) report.unusedWithoutPhoto = unusedTakedowns;
  // Lo mismo con `mainPhotos`: una foto dada que no encuentra su producto no puede quedarse callada.
  const unusedChosen = unusedMainPhotos(settings, named);
  if (unusedChosen.length) report.unusedMainPhotos = unusedChosen;
  for (const entry of listOf(settings.retired)) {
    const found = records.some(record => (entry.id !== undefined ? record.id === entry.id : record.model !== undefined && modelKey(record.model) === modelKey(entry.model)));
    if (!found) report.retiredWithoutRecord.push(entry);
  }

  // Una importación que da muchas menos fichas que las que hay parece una descarga incompleta.
  const before = listOf(existing?.products).length;
  const fresh = records.length - kept.length;
  if (before && fresh < before * MIN_PRODUCED_SHARE && !acceptDrop) {
    stops.push(`La descarga parece incompleta: esta vez salen ${formatCount(fresh)} fichas de lo bajado y el archivo de ${brandId} tiene ${formatCount(before)}. Revisa la descarga. --aceptar-baja solo deja seguir la importación: las fichas que no salen se conservan como estaban, no se retiran ni se borran; para retirar un producto, agrégalo a retired en la configuración de la marca.`);
  }

  // Cada ficha, sola, frente al validador del catálogo: lo que rechace se retiene con su mensaje. Si el archivo de la
  // marca ya tenía ese producto (con el mismo id, o el de antes de su página, que esta ficha iba a reemplazar), se
  // conserva la ficha de antes, tal como estaba y con su foto, y el informe la cuenta entre las conservadas
  // (`KEPT_REJECTED`): una versión rechazada nunca borra un producto publicado. La ficha de antes de otra página que
  // tenía su nombre también vuelve, con su propio motivo. Una ficha nueva rechazada solo se retiene.
  const previousById = new Map(listOf(existing?.products).filter(previous => previous && typeof previous === 'object').map(previous => [previous.id, previous]));
  const accepted = [];
  for (const record of records) {
    if (keptIds.has(record.id)) { accepted.push(record); continue; }
    const errors = validateCatalog({ schemaVersion: 1, categories: handWritten.categories, products: [record], origins: { [record.id]: { file: `${brandId}.json`, index: 0 } } }, registry)
      .filter(error => !error.includes('categoría pendiente de aprobación'));
    if (errors.length) {
      const candidate = produced.find(item => item.record.id === record.id);
      report.held.push({ title: candidate?.title ?? record.name, url: textOf(record.source?.url), reason: `${REJECTED}: ${errors.join(' ')}` });
      // La ficha de antes no es de esta descarga: no pasa por la prueba de origen ni lleva una foto convertida.
      rawById.delete(record.id);
      const previous = previousById.get(record.id);
      if (previous) {
        accepted.push(asKept(previous));
        report.kept.push({ id: previous.id, name: previous.name, url: textOf(previous.source?.url), reason: KEPT_REJECTED });
      }
      accepted.push(...restoreDisplaced(displaced, record.id, { report, settings, reason: KEPT_REJECTED }));
      continue;
    }
    accepted.push(record);
  }

  // La prueba de origen: cada texto de cada ficha nueva está en su página bajada. Si no, no se escribe nada. El sustantivo
  // de la configuración puede estar en una página hermana.
  const siblingsOf = siblingTexts(rows);
  const withNoun = record => [settings.nouns, settings.nounsBeforeName].some(map => byCodeOrPage(map, record.model, record.source?.url) !== undefined);
  for (const record of accepted) {
    const raw = rawById.get(record.id);
    if (!raw) continue;
    for (const { field, text } of proveOrigin(record, raw, settings, withNoun(record) ? siblingsOf(raw) : [])) {
      stops.push(`La prueba de origen no encuentra en la página bajada ${field} de ${record.id} (${record.source.url}): «${text}». Es un defecto del importador o del lector de la marca; no se escribe nada.`);
    }
  }

  // La foto principal de cada ficha nueva aprobada: la orden la convierte. Antes, el servidor de sus páginas. Las fichas
  // cuya página publica una foto que `withoutPhoto` quita: la orden no las retiene por no tener datos.
  const takenDown = [];
  const fillers = [];
  for (const record of accepted) {
    const raw = rawById.get(record.id);
    if (!raw || record.status !== 'approved') continue;
    const { job, reason } = photoJobFor(rowById.get(record.id), record, settings);
    if (job) photoJobs.push(job);
    else dropText(report, 'foto', /** @type {string} */ (reason), record.source.url);
    if (reason === PLACEHOLDER_REASON) fillers.push(record.id);
    if (photoTakenDown(rowById.get(record.id), record, settings)) takenDown.push(record.id);
  }
  const pageOf = new Map(accepted.map(record => [record.id, textOf(record.source?.url)]));
  const pages = photoJobs.map(job => ({ id: job.id, brandId, url: /** @type {string} */ (pageOf.get(job.id)) }));
  const { hosts, hidden } = checkPhotoPages(pages, registry);
  for (const host of hosts) {
    stops.push(`Las fotos de ${brand.name} vienen de ${host}, que no es un sitio de ${brand.name} en el registro de investigación. Agrega ese sitio a la marca en research/Sercom_Active_Fuentes_Catalogos.json, con su verificación, y vuelve a correr la orden.`);
  }
  for (const id of hidden) dropText(report, 'foto', 'el registro de investigación no deja publicar la página del producto', pageOf.get(id));
  const jobs = photoJobs.filter(job => !hidden.has(job.id)).sort((a, b) => (a.id < b.id ? -1 : 1));

  const sorted = accepted.map(ordered).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  report.written = sorted.length;
  report.retired = sorted.filter(record => record.status === 'retired').map(record => record.id);
  return { stops, records: sorted, photoJobs: jobs, takenDown, fillers, displaced, report };
}
