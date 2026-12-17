// La orden del importador, sin la línea de comandos: lee la carpeta bajada y los datos del proyecto, revisa, transforma,
// convierte las fotos, revisa el resultado entero con el validador y, si nada la detiene, escribe el archivo de la
// marca, su manifiesto, sus fotos y su informe. scripts/importar-catalogo.mjs la llama con los argumentos; las
// pruebas, con una copia temporal de los datos del proyecto.
//
// Nada queda a medias: todo se arma en memoria (las fotos, en una carpeta temporal) y los archivos se reemplazan al
// final: primero el archivo de la marca y su manifiesto, luego el informe y al final las fotos. Si algo falla al
// escribir, se devuelve lo que había; si el programa se corta (lo matan, se va la luz), la siguiente corrida quita
// primero lo que quedó (los «.importando» y la carpeta temporal) y lo dice, y al final quita cada foto de la marca que
// no usa ninguna ficha, la lea o no en el archivo de antes. Con `simulate` se hace todo, también convertir las fotos, y
// no se escribe nada.
//
// El manifiesto (`<brandId>.manifiesto.json`) dice qué fichas escribió el importador y la huella de cada una tal como
// la escribió. Al empezar, una ficha del archivo de la marca que no está en el manifiesto, o cuya huella cambió, detiene
// la corrida: el archivo se editó a mano, y la corrida no lo pisa sin decirlo. `npm run validate:catalog` hace la misma
// comparación, con el mismo mensaje, antes de compilar (scripts/catalog-files.mjs).
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { importedFileLabel, mergeCatalog } from '../../src/lib/catalog-merge.mjs';
import { photoSourceErrors, validateCatalog } from '../../src/lib/catalog-policy.mjs';
import { brandFile, CATALOG_FILE, handEdits, handEditsWayOut, IMPORTED_DIRECTORY, manifestEntry, manifestFile, manifestProblem, manifestText, readImportedFiles, readManifest, recordChecksum } from '../catalog-files.mjs';
import { reviewCatalogText } from '../catalog-text.mjs';
import { checkProductPhotos, PHOTO_FOLDER } from '../product-photos.mjs';
import { validateModule } from './ajustes.mjs';
import { auditRows } from './auditoria.mjs';
import { dropText } from './contenido.mjs';
import { listOf, mainImage, pageAddress, parseRows, ROWS_FILE, textOf } from './entrada.mjs';
import { convertPhoto, imageFor, photoFile, PLACEHOLDER_REASON, sha256Of, unusedPlaceholders } from './fotos.mjs';
import { countBlocks, renderFinding, renderReport, renderStops, renderSummary, sharedGroups } from './informe.mjs';
import { normalizeText } from '../../src/lib/text.mjs';
import { EMPTY_DOWNLOAD, hasProductData, KEPT_REJECTED, keptVersion, NO_PRODUCT_DATA, ordered, REJECTED, restoreDisplaced, retiredBy, transformRows } from './transformar.mjs';

/** La carpeta de los módulos de las marcas. */
export const MODULES_DIRECTORY = fileURLToPath(new URL('./marcas/', import.meta.url));
/** Los archivos de datos que lee la orden, relativos a la carpeta del proyecto. */
const REGISTRY_FILE = 'research/Sercom_Active_Fuentes_Catalogos.json';
const BRANDS_FILE = 'src/data/brands.json';
const EXAMPLES_FILE = 'src/data/preview/example-products.json';
/** Cuántas fotos se convierten a la vez. */
const PHOTO_WORKERS = 4;

/** El informe de una marca, relativo a la carpeta del proyecto. El archivo de la marca, su manifiesto (cómo se escribe y
 * cómo se compara con el archivo) y la huella de una ficha están en scripts/catalog-files.mjs: el validador y las
 * pruebas los usan también. */
export { brandFile, manifestFile, manifestEntry, manifestText, recordChecksum, handEdits };
export const reportFile = brandId => `${IMPORTED_DIRECTORY}/${brandId}.informe.md`;
/** El texto del archivo de una marca: JSON con dos espacios y un salto de línea al final. */
export const fileText = (brandId, products) => `${JSON.stringify({ schemaVersion: 1, brandId, products }, null, 2)}\n`;

/** El principio del nombre de la carpeta temporal de una corrida: la marca y la carpeta del proyecto. */
const workPrefix = (root, brandId) => `importar-${brandId}-${createHash('sha256').update(resolve(root)).digest('hex').slice(0, 12)}-`;

/**
 * Lo que dejó una corrida que se cortó: los archivos «.importando» de la carpeta de fotos y de la de los archivos
 * importados, y las carpetas temporales de esta marca y este proyecto. Con `remove`, los quita.
 * @returns {Promise<string[]>} lo que encontró
 */
async function leftovers(root, brandId, remove) {
  const found = [];
  for (const folder of [PHOTO_FOLDER, IMPORTED_DIRECTORY]) {
    let names = [];
    try { names = await readdir(join(root, folder)); } catch { continue; }
    for (const name of names.filter(item => item.endsWith('.importando')).sort()) found.push(join(root, folder, name));
  }
  const prefix = workPrefix(root, brandId);
  let temporary = [];
  try { temporary = await readdir(tmpdir()); } catch { /* sin carpeta temporal no hay restos */ }
  for (const name of temporary.filter(item => item.startsWith(prefix)).sort()) found.push(join(tmpdir(), name));
  if (remove) for (const path of found) await rm(path, { recursive: true, force: true });
  return found;
}
/** Cómo se nombra un resto: relativo a la carpeta del proyecto si está en ella. */
const shownPath = (root, path) => (relative(root, path).startsWith('..') ? path : relative(root, path));

/**
 * Las fotos de la carpeta de fotos que son de una marca y que no usa ninguna de las fichas dadas: su nombre empieza con
 * el id de la marca y un guion (y no con el de otra marca cuyo id empieza así), y no es un «.importando».
 * @param {string} root
 * @param {string} brandId
 * @param {unknown} brands la lista de brands.json
 * @param {unknown[][]} lists las fichas que usan fotos (las de la marca ahora, las escritas a mano, las de otros archivos)
 * @returns {Promise<string[]>} los nombres, en orden
 */
export async function unusedPhotos(root, brandId, brands, lists) {
  const used = new Set(lists.flat().map(record => record?.image?.file).filter(file => typeof file === 'string'));
  const longer = listOf(brands).map(entry => entry?.id).filter(id => typeof id === 'string' && id !== brandId && id.startsWith(`${brandId}-`));
  let names = [];
  try { names = await readdir(join(root, PHOTO_FOLDER)); } catch { return []; }
  return names.filter(name => name.startsWith(`${brandId}-`) && !longer.some(id => name.startsWith(`${id}-`)) && !name.endsWith('.importando') && !used.has(name)).sort();
}

/** Las filas en un orden que no depende del orden de la descarga: por su página y, entre iguales, por su texto. */
const sortRows = rows => rows
  .map(row => ({ row, key: pageAddress(row?.url), text: JSON.stringify(row) }))
  .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.text < b.text ? -1 : a.text > b.text ? 1 : 0))
  .map(entry => entry.row);

/** Corre `work` sobre cada elemento, `workers` a la vez, y devuelve los resultados en el orden de la lista. */
async function pool(items, workers, work) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(workers, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await work(items[index]);
    }
  }));
  return results;
}

const fail = (stops, brand) => ({ ok: false, stops, lines: renderStops(brand, stops) });

/**
 * Dos fichas de la marca que llevarían el mismo nombre: una ficha publicada que vuelve porque la versión de esta vez de
 * su página no se escribe (la página no trajo datos del producto, o el validador del catálogo la rechaza) y un producto
 * de otra página que esta vez lleva su nombre. El sitio no publica dos productos con el mismo nombre, y ninguna de las
 * dos se quita sola: la orden se detiene sin escribir ni borrar nada, y dice cuáles son, de qué páginas y qué hacer.
 * @param {{ brand: { id: string, name: string }, records: any[], report: any, emptyVersion: Map<string, any> }} input
 *   `records`: las fichas que se escribirían, en su orden; `emptyVersion`: por cada ficha de antes que vuelve porque su
 *   página no trajo datos, la ficha de esta vez de esa página
 * @returns {{ stops: string[], replaces: string[] }} los mensajes, y el principio de la línea del validador que cada uno
 *   reemplaza (la que nombra las dos fichas por su posición en el archivo)
 */
function sameNameStops({ brand, records, report, emptyVersion }) {
  const reasons = new Map(report.kept.map(entry => [entry.id, entry.reason]));
  const position = index => `${importedFileLabel(brandFile(brand.id))}: products[${index}]`;
  const settingsFile = `scripts/importar/marcas/${brand.id}.mjs`;
  const urlOf = record => textOf(record.source?.url);
  const first = new Map();
  const stops = [];
  const replaces = [];
  for (const [index, record] of records.entries()) {
    const key = normalizeText(record.name);
    if (!first.has(key)) {
      first.set(key, index);
      continue;
    }
    const pair = [records[first.get(key)], record];
    const back = pair.find(item => [EMPTY_DOWNLOAD, KEPT_REJECTED].includes(reasons.get(item.id)));
    if (!back) continue;
    const other = pair.find(item => item !== back);
    const parts = [`Dos fichas de ${brand.name} llevarían el mismo nombre, «${back.name}»: ${back.id} (${urlOf(back)}) y ${other.id} (${urlOf(other)}).`];
    if (reasons.get(back.id) === EMPTY_DOWNLOAD) {
      const version = /** @type {any} */ (emptyVersion.get(back.id));
      const entry = version.model !== undefined ? `{ model: '${version.model}' }` : `{ id: '${version.id}' }`;
      parts.push(`${back.id} es la ficha publicada de su página y se conserva porque esta vez su página no trajo datos del producto; ${other.id}, de otra página, lleva esta vez ese nombre.`,
        'El sitio no publica dos productos con el mismo nombre: no se escribe nada y no se borra nada. Mira las dos páginas en lo bajado.',
        `Si el producto que la página de ${back.id} da esta vez ya no se ofrece, retíralo con retired en ${settingsFile} (${entry}) y vuelve a correr la orden: la ficha de antes se quita y ${other.id} se escribe con ese nombre.`,
        'Si no, espera a la siguiente descarga: cuando esa página vuelva con datos, su ficha de esta vez reemplaza a la de antes.');
    } else {
      const rejection = report.held.find(entry => pageAddress(entry.url) === pageAddress(urlOf(back)) && String(entry.reason).startsWith(REJECTED));
      parts.push(`${back.id} es la ficha publicada de su página y se conserva porque el validador del catálogo rechaza la versión que su página da esta vez${rejection ? ` («${rejection.reason}»)` : ''}; ${other.id}, de otra página, lleva esta vez ese nombre.`,
        'El sitio no publica dos productos con el mismo nombre: no se escribe nada y no se borra nada.',
        'Mira las dos páginas en lo bajado y espera a la siguiente descarga: cuando esa página vuelva con una versión que el validador acepte, su ficha de esta vez reemplaza a la de antes.',
        'Retirar una de las dos con retired no basta: una ficha retirada también lleva su nombre.');
    }
    stops.push(parts.join(' '));
    replaces.push(`${position(index)}.name: repite el nombre de ${position(first.get(key))};`);
  }
  return { stops, replaces };
}

/**
 * Importa una marca.
 * @param {{
 *   root: string, brandId: string, folder: string, simulate?: boolean, acceptDrop?: boolean,
 *   modulesDirectory?: string, module?: Record<string, any>,
 *   beforeWrite?: (path: string) => void | Promise<void>,
 * }} options `root`: la carpeta del proyecto; `folder`: la carpeta bajada; `module`: el módulo de la marca ya cargado
 *   (si no, se carga de `modulesDirectory`); `beforeWrite`: se llama antes de escribir o quitar cada archivo (las
 *   pruebas lo usan para hacer fallar una escritura a la mitad)
 * @returns {Promise<{ ok: boolean, stops: string[], lines: string[], records?: any[], report?: any, written?: string[] }>}
 */
export async function importBrand({ root, brandId, folder, simulate = false, acceptDrop = false, modulesDirectory = MODULES_DIRECTORY, module, beforeWrite = () => {} }) {
  const readJson = async path => JSON.parse(await readFile(join(root, path), 'utf8'));
  const [brands, registry, handWritten, examples] = await Promise.all([readJson(BRANDS_FILE), readJson(REGISTRY_FILE), readJson(CATALOG_FILE), readJson(EXAMPLES_FILE)]);
  const brand = (Array.isArray(brands) ? brands : []).find(entry => entry?.id === brandId);
  if (!brand) return fail([`«${brandId}» no es una marca de ${BRANDS_FILE}; usa el id de una marca, como golden-eagle.`], { id: brandId, name: brandId });

  // Lo que dejó una corrida que se cortó se quita primero (en una simulación, solo se dice).
  const left = await leftovers(root, brandId, !simulate);
  const notes = !left.length ? [] : [simulate
    ? `Quedan restos de una importación que se cortó; la siguiente corrida sin --simular los quita: ${left.map(path => shownPath(root, path)).join(', ')}.`
    : `Se quitaron los restos de una importación que se cortó: ${left.map(path => shownPath(root, path)).join(', ')}.`];
  const stop = (stops, which) => {
    const result = fail(stops, which);
    return { ...result, lines: [...notes, ...result.lines] };
  };

  // El módulo de la marca, revisado.
  let brandModule = module;
  if (!brandModule) {
    const path = join(modulesDirectory, `${brandId}.mjs`);
    if (!existsSync(path)) return stop([`${brand.name} no tiene módulo: escribe scripts/importar/marcas/${brandId}.mjs con su configuración (docs/importar-un-catalogo.md dice cómo).`], brand);
    brandModule = { ...(await import(pathToFileURL(path).href)) };
  }
  const categories = Array.isArray(handWritten?.categories) ? handWritten.categories : [];
  const moduleErrors = validateModule(brandModule, { categoryIds: categories.map(category => category.id), brandId, registry, categories });
  if (moduleErrors.length) return stop(moduleErrors.map(error => `El módulo de ${brandId}: ${error}`), brand);
  const { settings } = brandModule;

  // Las filas bajadas.
  const rowsPath = join(folder, ROWS_FILE);
  if (!existsSync(rowsPath)) return stop([`${folder} no tiene ${ROWS_FILE}: pasa la carpeta de la descarga de la marca, la que tiene ${ROWS_FILE} e imagenes/.`], brand);
  const parsed = parseRows(await readFile(rowsPath, 'utf8'));
  if (parsed.error) return stop([parsed.error], brand);
  const rows = sortRows(parsed.rows);

  // La revisión de lo bajado, antes de transformar nada.
  const audit = auditRows(rows, settings);
  if (audit.stops.length) return stop(audit.stops.map(renderFinding), brand);

  // Lo que ya hay: el archivo de esta marca y los de las otras.
  const imported = await readImportedFiles(root);
  if (imported.errors.length) return stop(imported.errors.map(error => `La carpeta ${IMPORTED_DIRECTORY}: ${error}`), brand);
  const own = brandFile(brandId);
  const existingFile = imported.files.find(entry => entry.file === own);
  const otherFiles = imported.files.filter(entry => entry.file !== own);
  const existing = existingFile?.data && Array.isArray(existingFile.data.products) ? existingFile.data : null;

  // El archivo de la marca, como lo escribió el importador: si alguien lo editó, se detiene y lo dice.
  // Sin un manifiesto que se pueda leer no se sabe si se editó: una línea dice cómo escribirlo de nuevo.
  if (existing) {
    const { manifest, problem } = await readManifest(root, brandId);
    if (problem) return stop([manifestProblem(brandId, problem)], brand);
    const edited = handEdits(existing.products, manifest, brandId);
    if (edited.length) {
      return stop([...edited, handEditsWayOut(brandId)], brand);
    }
  }

  const result = transformRows({ brand, rows, module: brandModule, handWritten, otherFiles, existing, registry, brands, notices: audit.notices, acceptDrop });
  if (result.stops.length) return stop(result.stops, brand);
  const { records, report } = result;

  // Las fotos: cada una convertida en una carpeta temporal.
  const work = await mkdtemp(join(tmpdir(), workPrefix(root, brandId)));
  try {
    const photosDir = join(work, 'fotos');
    await mkdir(photosDir);
    const byId = new Map(records.map(record => [record.id, record]));
    const base = resolve(folder);
    const converted = await pool(result.photoJobs, PHOTO_WORKERS, async job => {
      const path = resolve(base, job.file);
      if (!path.startsWith(base + sep)) return { job, problem: 'la foto está fuera de la carpeta de la descarga' };
      let data;
      try { data = await readFile(path); } catch { return { job, problem: 'el archivo de la foto no está en la carpeta' }; }
      return { job, ...(await convertPhoto(data, (settings.placeholderPhotos ?? []).filter(value => /^[0-9a-f]{64}$/.test(value)))) };
    });
    const photos = new Map();
    // Las fichas cuya foto principal es de relleno: por su dirección o el sha256 declarado (la transformación) o por el
    // sha256 de los bytes del archivo (la conversión).
    const fillers = new Set(result.fillers);
    for (const item of converted) {
      const record = byId.get(item.job.id);
      if ('problem' in item) {
        dropText(report, 'foto', item.problem, textOf(record.source?.url));
        if (item.problem === PLACEHOLDER_REASON) fillers.add(record.id);
        continue;
      }
      await writeFile(join(photosDir, photoFile(record.id)), item.data);
      photos.set(photoFile(record.id), item.data);
      record.image = imageFor(record);
    }
    // Una ficha aprobada de esta vez que, ya con su foto convertida o sin ella, no lleva foto, descripción,
    // características ni especificaciones (lo que la página publica: la foto que `withoutPhoto` quita cuenta) no se
    // escribe. Si es nueva, se retiene: su página diría solo un nombre. Si el archivo de la marca ya la tenía, la descarga
    // no trajo sus datos y se conserva la de antes, tal como estaba y con su foto: una descarga vacía nunca borra un
    // producto publicado. La de antes pierde su foto si `withoutPhoto` la quita, o si la foto que la página publica es de
    // relleno (`placeholderPhotos`): una foto de relleno no es un dato del producto y no vuelve de la ficha de antes; su
    // archivo se quita con las demás fotos que no usa ninguna ficha. Lo mismo cuando la ficha de esta vez lleva otro
    // código que la de antes de su página: la nueva se retiene, la de antes se conserva con ese motivo (y sin la foto de
    // relleno) y deja de contarse entre las reemplazadas; y la de antes de otra página que tenía su nombre también
    // vuelve, con su propio motivo (`restoreDisplaced`). Las fichas conservadas de antes por otro motivo quedan como
    // estaban, con su foto.
    const keptIds = new Set([...report.kept.map(entry => entry.id), ...report.failedPages.map(page => page.kept).filter(Boolean)]);
    const takenDown = new Set(result.takenDown);
    const previousById = new Map(listOf(existing?.products).filter(previous => previous && typeof previous === 'object').map(previous => [previous.id, previous]));
    const held = new Set();
    const restored = new Map();
    const displacedBack = [];
    /** Por cada ficha de antes que vuelve porque su página no trajo datos, la ficha de esta vez de esa página. */
    const emptyVersion = new Map();
    for (const record of records) {
      if (record.status !== 'approved' || keptIds.has(record.id) || takenDown.has(record.id) || hasProductData(record)) continue;
      const filler = fillers.has(record.id);
      const back = restoreDisplaced(result.displaced, record.id, { report, settings, reason: EMPTY_DOWNLOAD, filler });
      for (const item of back) emptyVersion.set(item.id, record);
      displacedBack.push(...back);
      const previous = previousById.get(record.id);
      if (!previous) {
        held.add(record.id);
        report.held.push({ title: record.name, url: textOf(record.source?.url), reason: NO_PRODUCT_DATA });
        continue;
      }
      const kept = keptVersion(previous, settings, report);
      // La foto de relleno de su página ya se contó entre lo dejado fuera.
      if (kept.image && filler) delete kept.image;
      restored.set(record.id, kept);
      emptyVersion.set(record.id, record);
      report.kept.push({ id: previous.id, name: previous.name, url: textOf(previous.source?.url), reason: EMPTY_DOWNLOAD });
    }
    const final = [...records.filter(record => !held.has(record.id)).map(record => restored.get(record.id) ?? record), ...displacedBack]
      .map(ordered).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    // Lo retirado se cuenta sobre lo que se escribe: una ficha de antes que vuelve puede estar retirada.
    report.retired = final.filter(record => record.status === 'retired').map(record => record.id);
    report.retiredWithoutRecord = listOf(settings.retired).filter(entry => !final.some(retiredBy({ retired: [entry] })));

    // Una entrada de `placeholderPhotos` que no es la foto principal de ninguna fila de lo bajado: el informe y la consola
    // la nombran. El sha256 de los bytes de cada foto se calcula solo si queda alguna entrada sin encontrar.
    let unusedFills = unusedPlaceholders(settings, rows);
    if (unusedFills.some(value => /^[0-9a-f]{64}$/.test(value))) {
      const hashes = new Set();
      for (const file of rows.map(mainImage).map(image => textOf(image?.file)).filter(Boolean)) {
        const path = resolve(base, file);
        if (!path.startsWith(base + sep)) continue;
        try { hashes.add(sha256Of(await readFile(path))); } catch { /* sin archivo no hay huella */ }
      }
      unusedFills = unusedPlaceholders(settings, rows, hashes);
    }
    if (unusedFills.length) report.unusedPlaceholderPhotos = unusedFills;

    // Las fotos de las fichas conservadas siguen en la carpeta del proyecto: se revisan con las nuevas.
    for (const record of final) {
      const file = record.image?.file;
      if (record.status !== 'approved' || !file || photos.has(file)) continue;
      const current = join(root, PHOTO_FOLDER, file);
      if (existsSync(current)) await copyFile(current, join(photosDir, file));
    }

    // El resultado entero frente al validador: si algo no pasa, no se escribe nada. Dos fichas con el mismo nombre, una
    // de antes que vuelve y una de esta vez, se dicen por su id y su página, con qué hacer (`sameNameStops`), en lugar
    // de la línea del validador que las nombra por su posición en el archivo.
    const twins = sameNameStops({ brand, records: final, report, emptyVersion });
    const merged = mergeCatalog(handWritten, [...otherFiles, { file: own, data: { schemaVersion: 1, brandId, products: final } }]);
    const errors = [
      ...merged.errors, ...validateCatalog(merged.catalog, registry),
      ...reviewCatalogText(merged.catalog, { registry, brands, examples }), ...photoSourceErrors(merged.catalog, registry),
      ...await checkProductPhotos({ products: final }, photosDir, PHOTO_FOLDER),
    ].filter(error => !twins.replaces.some(start => error.startsWith(start)));
    if (twins.stops.length || errors.length) {
      return stop([...twins.stops, ...(errors.length ? ['El resultado no pasa el validador del catálogo; es un defecto del importador o de la configuración de la marca:', ...errors] : [])], brand);
    }

    // Los productos distintos con la misma foto o el mismo documento, para que el informe los liste.
    const photoHashes = new Map();
    for (const record of final) {
      const file = record.image?.file;
      if (file && existsSync(join(photosDir, file))) photoHashes.set(record.id, createHash('sha256').update(await readFile(join(photosDir, file))).digest('hex'));
    }
    report.shared = sharedGroups(final, photoHashes);
    report.blocks = countBlocks(final);
    report.written = final.length;
    const json = fileText(brandId, final);
    const markdown = renderReport(report, rows);

    // Las fotos de esta marca que no usa ninguna ficha: cada foto de la carpeta cuyo nombre empieza con el id de la
    // marca (y no con el de otra marca más larga), que no usan las fichas de ahora, las escritas a mano ni las de los
    // otros archivos. Se leen de la carpeta, no del archivo de antes: así se quita también la que dejó una corrida cortada.
    const unused = await unusedPhotos(root, brandId, brands, [final, listOf(handWritten?.products), ...otherFiles.map(entry => listOf(entry.data?.products))]);
    const removal = !unused.length ? [] : [`Fotos de la marca que no usa ninguna ficha, ${simulate ? 'que se quitarían' : 'quitadas'}: ${unused.join(', ')}.`];
    const lines = [...notes, ...renderSummary(report, { simulate, photos: final.filter(record => record.image).length }), ...removal];
    if (simulate) return { ok: true, stops: [], lines, records: final, report, written: [] };

    // El orden: el manifiesto con las fichas de antes y las de ahora (así, si el programa se corta entre los dos, el
    // archivo de la marca, el de antes o el nuevo, sigue de acuerdo con su manifiesto), el archivo de la marca, el
    // manifiesto de ahora, el informe y, al final, las fotos, que esperaron convertidas en la carpeta temporal.
    const entries = final.map(manifestEntry);
    const both = [...entries, ...(existing?.products ?? []).map(manifestEntry).filter(entry => !entries.some(item => item.id === entry.id && item.sha256 === entry.sha256))];
    const written = await replaceFiles(root, work, [
      { path: manifestFile(brandId), data: Buffer.from(manifestText(brandId, both)) },
      { path: own, data: Buffer.from(json) },
      { path: manifestFile(brandId), data: Buffer.from(manifestText(brandId, entries)) },
      { path: reportFile(brandId), data: Buffer.from(markdown) },
      ...[...photos].map(([file, data]) => ({ path: `${PHOTO_FOLDER}/${file}`, data })),
      ...unused.map(file => ({ path: `${PHOTO_FOLDER}/${file}`, data: null })),
    ], beforeWrite);
    return { ok: true, stops: [], lines, records: final, report, written };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/**
 * Escribe (o quita, con `data: null`) cada archivo; si algo falla, devuelve todos a como estaban. Un archivo que ya
 * tiene esos bytes no se toca.
 * @returns {Promise<string[]>} los archivos que cambiaron
 */
async function replaceFiles(root, work, changes, beforeWrite) {
  const backup = join(work, 'antes');
  const done = [];
  try {
    for (const [index, { path, data }] of changes.entries()) {
      const target = join(root, path);
      const before = existsSync(target) ? await readFile(target) : null;
      if (data === null ? before === null : before !== null && before.equals(data)) continue;
      await beforeWrite(path);
      // Cada cambio guarda lo que había en su propia carpeta: un archivo que se escribe dos veces vuelve al de antes.
      const saved = join(backup, String(index), path);
      if (before !== null) {
        await mkdir(dirname(saved), { recursive: true });
        await writeFile(saved, before);
      }
      done.push({ path, target, saved: before !== null ? saved : null });
      if (data === null) await rm(target);
      else {
        await mkdir(dirname(target), { recursive: true });
        const temporary = `${target}.importando`;
        await writeFile(temporary, data);
        await rename(temporary, target);
      }
    }
  } catch (error) {
    for (const { target, saved } of done.reverse()) {
      await rm(`${target}.importando`, { force: true });
      if (saved) await copyFile(saved, target);
      else await rm(target, { force: true });
    }
    throw error;
  }
  return [...new Set(done.map(entry => entry.path))];
}
