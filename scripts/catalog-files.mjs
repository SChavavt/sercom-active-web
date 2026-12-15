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
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { importedFileLabel, IMPORTED_FOLDER, MANIFEST_SUFFIX, mergeCatalog } from '../src/lib/catalog-merge.mjs';

/** El catálogo escrito a mano, relativo a la carpeta del proyecto. */
export const CATALOG_FILE = 'src/data/catalog.json';
/** La carpeta de los archivos importados, relativa a la carpeta del proyecto. */
export const IMPORTED_DIRECTORY = `src/data/${IMPORTED_FOLDER}`;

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
 * ruta de cada archivo importado que se leyó.
 * @param {string} root
 * @returns {Promise<{ catalog: ReturnType<typeof mergeCatalog>['catalog'], errors: string[], files: string[] }>}
 */
export async function readCatalog(root) {
  const handWritten = JSON.parse(await readFile(join(root, CATALOG_FILE), 'utf8'));
  const { files, errors } = await readImportedFiles(root);
  const merged = mergeCatalog(handWritten, files);
  return { catalog: merged.catalog, errors: [...errors, ...merged.errors], files: files.map(entry => entry.file) };
}
