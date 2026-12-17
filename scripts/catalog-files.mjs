// El catálogo como lo ve la compilación, leído del disco: src/data/catalog.json unido a los archivos del importador
// (src/data/importado/<brandId>.json) con `mergeCatalog` (src/lib/catalog-merge.mjs). Es la única lectura del catálogo
// desde el disco: la usan el validador (`validateProject`, scripts/validate-catalog.mjs), el escáner
// (`loadProjectData`, scripts/scan-dist.mjs) y las pruebas (`loadProjectData`, tests/helpers.mjs). Así los tres ven las
// mismas fichas que la compilación, que carga esa carpeta con su propio patrón en src/lib/site-data.mjs.
//
// La carpeta: sin ella, o vacía, no hay fichas importadas (está bien). Se leen los archivos que terminan en «.json»,
// como el patrón de la compilación, salvo los manifiestos del importador («.manifiesto.json»), que tampoco lee la
// compilación; otro archivo (la nota LEEME.md, un .gitkeep) no se lee y no es un error. Una
// subcarpeta y un archivo «.json» cuyo nombre empieza con un punto (.msa.json) son un error: la compilación no los
// leería y el sitio perdería esas fichas sin aviso. Un archivo «.json» que no es JSON válido es un error que lo
// nombra. catalog.json se lee como siempre: si falta o no es JSON, la lectura falla con el error del programa.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { importedFileLabel, IMPORTED_FOLDER, MANIFEST_SUFFIX, mergeCatalog } from '../src/lib/catalog-merge.mjs';
import { pageAddress } from './importar/entrada.mjs';

/** El catálogo escrito a mano, relativo a la carpeta del proyecto. */
export const CATALOG_FILE = 'src/data/catalog.json';
/** La carpeta de los archivos importados, relativa a la carpeta del proyecto. */
export const IMPORTED_DIRECTORY = `src/data/${IMPORTED_FOLDER}`;

/** El archivo de una marca y su manifiesto, relativos a la carpeta del proyecto. */
export const brandFile = brandId => `${IMPORTED_DIRECTORY}/${brandId}.json`;
export const manifestFile = brandId => `${IMPORTED_DIRECTORY}/${brandId}${MANIFEST_SUFFIX}`;
/** La huella de una ficha tal como se escribe: sha256 de su JSON. */
export const recordChecksum = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');
/** Una entrada del manifiesto: el id de la ficha, su página y su huella. */
export const manifestEntry = record => ({ id: record.id, page: pageAddress(record?.source?.url), sha256: recordChecksum(record) });
/**
 * El texto del manifiesto de una marca, con sus entradas ordenadas por id y por huella: el que escribe el importador
 * (scripts/importar/orden.mjs). Las pruebas y los escenarios que escriben un archivo importado escriben su manifiesto con
 * `manifestOf`, que usa esta misma función.
 */
export const manifestText = (brandId, entries) => `${JSON.stringify({ schemaVersion: 1, brandId, records: [...entries]
  .sort((a, b) => (a.id !== b.id ? (a.id < b.id ? -1 : 1) : a.sha256 < b.sha256 ? -1 : a.sha256 > b.sha256 ? 1 : 0)) }, null, 2)}\n`;
/** El manifiesto que el importador escribe para estas fichas de una marca. */
export const manifestOf = (brandId, products) => manifestText(brandId, products.map(manifestEntry));

/**
 * Las fichas del archivo de una marca que el importador no escribió así: las que no están en su manifiesto y las que
 * cambiaron desde que se escribieron. Sin manifiesto, ninguna está en él (quien la llama dice antes, en una línea, que
 * el manifiesto falta: `readManifest`). La usan el importador, que se detiene antes
 * de escribir (scripts/importar/orden.mjs), y el validador, que se detiene antes de compilar (`manifestErrors`).
 * @param {any[]} products las fichas del archivo de la marca
 * @param {{ records?: { id: string, sha256: string }[] } | null} manifest
 * @param {string} brandId
 * @returns {string[]} un mensaje por ficha
 */
export function handEdits(products, manifest, brandId) {
  const entries = Array.isArray(manifest?.records) ? manifest.records : [];
  const out = [];
  for (const [index, record] of products.entries()) {
    const id = typeof record?.id === 'string' ? record.id : `products[${index}]`;
    const mine = entries.filter(entry => entry?.id === record?.id);
    if (!mine.length) out.push(`El archivo se editó a mano: la ficha ${id} de ${brandFile(brandId)} no la escribió el importador (no está en ${manifestFile(brandId)}).`);
    else if (!mine.some(entry => entry.sha256 === recordChecksum(record))) out.push(`El archivo se editó a mano: la ficha ${id} de ${brandFile(brandId)} cambió desde que el importador la escribió.`);
  }
  return out;
}

/** Qué hacer cuando el archivo de una marca se editó a mano: el mismo texto en el importador y en el validador. */
export const handEditsWayOut = brandId => `Para seguir, quita esa edición o esa ficha de ${brandFile(brandId)} (o borra ${brandFile(brandId)} y ${manifestFile(brandId)}) y vuelve a correr la orden: una ficha importada no se corrige a mano, se corrige en el módulo de la marca (docs/importar-un-catalogo.md).`;

/**
 * El manifiesto de una marca, leído de la carpeta del proyecto `root`: `{ manifest }`, o `{ problem }` con lo que le
 * pasa, que dice una sola línea (`manifestProblem`): falta, no es JSON válido o no tiene su lista de fichas. La usan el
 * importador, antes de comparar el archivo de la marca con él, y el validador (`manifestErrors`).
 * @param {string} root
 * @param {string} brandId
 * @returns {Promise<{ manifest: { records: { id: string, sha256: string }[] } | null, problem: '' | 'missing' | 'unreadable' | 'invalid' | 'no-records' }>}
 */
export async function readManifest(root, brandId) {
  let text;
  try {
    text = await readFile(join(root, manifestFile(brandId)), 'utf8');
  } catch (error) {
    return { manifest: null, problem: /** @type {any} */ (error)?.code === 'ENOENT' ? 'missing' : 'unreadable' };
  }
  let data;
  try { data = JSON.parse(text); } catch { return { manifest: null, problem: 'invalid' }; }
  if (!Array.isArray(data?.records)) return { manifest: null, problem: 'no-records' };
  return { manifest: data, problem: '' };
}

/**
 * La línea que dice qué le pasa al manifiesto de una marca y cómo se escribe de nuevo: borrar el archivo de la marca
 * (y el manifiesto que no sirve) y volver a correr el importador, que escribe los dos. El mismo texto en el importador y
 * en el validador. Sin manifiesto no se puede saber si el archivo se editó a mano: por eso nada sigue sin él.
 * @param {string} brandId
 * @param {'missing' | 'unreadable' | 'invalid' | 'no-records'} problem
 */
export function manifestProblem(brandId, problem) {
  const what = {
    missing: `Falta el manifiesto ${manifestFile(brandId)} del archivo ${brandFile(brandId)}`,
    unreadable: `El manifiesto ${manifestFile(brandId)} del archivo ${brandFile(brandId)} no se puede leer`,
    invalid: `El manifiesto ${manifestFile(brandId)} del archivo ${brandFile(brandId)} no es JSON válido`,
    'no-records': `El manifiesto ${manifestFile(brandId)} del archivo ${brandFile(brandId)} no tiene su lista de fichas («records»)`,
  }[problem];
  const remove = problem === 'missing' ? brandFile(brandId) : `${brandFile(brandId)} y ${manifestFile(brandId)}`;
  return `${what}: sin él no se puede saber si el importador escribió así las fichas del archivo. Para escribirlo de nuevo, borra ${remove} y vuelve a correr el importador con la carpeta de lo bajado de la marca (node scripts/importar-catalogo.mjs ${brandId} <carpeta>): escribe los dos.`;
}

/**
 * Cada archivo importado frente a su manifiesto (`<brandId>.manifiesto.json`, junto a él): si el manifiesto falta o no
 * se puede leer, una sola línea que lo dice y cómo escribirlo de nuevo (`manifestProblem`); si no, por cada archivo con
 * alguna ficha que el importador no escribió así, un mensaje por ficha y después qué hacer. El brandId es el nombre del
 * archivo, como lo escribe el importador. Un archivo sin lista de fichas no se compara: su error lo da la unión.
 * @param {string} root
 * @param {{ file: string, data: unknown }[]} files los archivos importados leídos (`readImportedFiles`)
 * @returns {Promise<string[]>}
 */
export async function manifestErrors(root, files) {
  const errors = [];
  for (const { file, data } of files) {
    const products = /** @type {any} */ (data)?.products;
    if (!Array.isArray(products)) continue;
    const brandId = file.slice(`${IMPORTED_DIRECTORY}/`.length, -'.json'.length);
    const { manifest, problem } = await readManifest(root, brandId);
    if (problem) { errors.push(manifestProblem(brandId, problem)); continue; }
    const edited = handEdits(products, manifest, brandId);
    if (edited.length) errors.push(...edited, handEditsWayOut(brandId));
  }
  return errors;
}

/**
 * Los archivos importados de la carpeta del proyecto `root`, leídos y sin unir: `{ file, data }` por cada «.json», con
 * `file` relativo a la carpeta del proyecto («src/data/importado/golden-eagle.json»), y los errores de la carpeta.
 * @param {string} root
 * @returns {Promise<{ files: { file: string, data: unknown }[], errors: string[] }>}
 */
export async function readImportedFiles(root) {
  const errors = [];
  const files = [];
  let entries;
  try {
    entries = await readdir(join(root, IMPORTED_DIRECTORY), { withFileTypes: true });
  } catch (error) {
    if (error?.code === 'ENOENT') return { files, errors };
    if (error?.code === 'ENOTDIR') return { files, errors: [`${IMPORTED_FOLDER}: es un archivo y debe ser una carpeta con los archivos del importador.`] };
    throw error;
  }
  for (const entry of [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const label = importedFileLabel(entry.name);
    if (entry.isDirectory()) {
      errors.push(`${label}: es una carpeta; los archivos importados van directamente en ${IMPORTED_FOLDER}/ (la compilación no lee las subcarpetas).`);
      continue;
    }
    if (!entry.name.endsWith('.json') || entry.name.endsWith(MANIFEST_SUFFIX)) continue;
    if (entry.name.startsWith('.')) {
      errors.push(`${label}: el nombre empieza con un punto y la compilación no lee ese archivo; el nombre de un archivo importado es su brandId.`);
      continue;
    }
    const file = `${IMPORTED_DIRECTORY}/${entry.name}`;
    let text;
    try {
      text = await readFile(join(root, file), 'utf8');
    } catch {
      errors.push(`${label}: no se pudo leer el archivo; revisa que se pueda abrir.`);
      continue;
    }
    try {
      files.push({ file, data: JSON.parse(text) });
    } catch {
      errors.push(`${label}: no es JSON válido; genera el archivo otra vez con el importador.`);
    }
  }
  return { files, errors };
}

/**
 * El catálogo unido de la carpeta del proyecto `root`: catalog.json y los archivos importados, con `mergeCatalog`.
 * `errors` lleva primero los de la carpeta y después los de la unión; el catálogo lleva lo que se pudo unir; `files`, la
 * ruta de cada archivo importado que se leyó, e `imported`, cada uno con lo que se leyó (`readImportedFiles`).
 * @param {string} root
 * @returns {Promise<{ catalog: ReturnType<typeof mergeCatalog>['catalog'], errors: string[], files: string[], imported: { file: string, data: unknown }[] }>}
 */
export async function readCatalog(root) {
  const handWritten = JSON.parse(await readFile(join(root, CATALOG_FILE), 'utf8'));
  const { files, errors } = await readImportedFiles(root);
  const merged = mergeCatalog(handWritten, files);
  return { catalog: merged.catalog, errors: [...errors, ...merged.errors], files: files.map(entry => entry.file), imported: files };
}
