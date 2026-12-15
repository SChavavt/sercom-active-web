// @ts-check
// Código solo de compilación: une el catálogo escrito a mano (src/data/catalog.json) con los archivos que escribe el
// importador, uno por marca (src/data/importado/<brandId>.json). Es puro: no lee el disco ni importa ningún archivo de
// datos; recibe los datos como argumentos. Lo usan `site-data.mjs` (con los archivos que carga la compilación) y
// `scripts/catalog-files.mjs` (con los que lee del disco el validador, el escáner y las pruebas), así que la compilación
// y los scripts ven las mismas fichas. Ningún script del navegador puede alcanzarlo (tests/build-mode.test.mjs).
//
// Las dos procedencias de una ficha (docs/catalogo-y-actualizaciones.md):
//   - escrita a mano, en catalog.json, con las palabras del sitio;
//   - importada, en importado/<brandId>.json: la escribe solo el importador, con el texto que publica el fabricante o
//     sin él, y nadie la corrige a mano: una ficha mal escrita se corrige en el importador y se genera otra vez.
// El catálogo unido lleva las fichas escritas a mano en su orden (el índice de cada una no cambia) y después las de
// cada archivo importado, por el nombre del archivo y, dentro de él, en su orden. `origins` dice de qué archivo y de
// qué posición viene cada ficha importada, por su id: una copia o una lista filtrada del catálogo lo siguen diciendo.
// Una ficha sin entrada en `origins` es escrita a mano. `validateCatalog` (catalog-policy.mjs) lee de ahí lo poco que
// cambia según la procedencia.

/** La versión del formato de un archivo importado. */
export const IMPORTED_SCHEMA_VERSION = 1;
/** Las claves de un archivo importado, exactamente estas y en este orden: `{ schemaVersion, brandId, products }`. */
export const IMPORTED_FILE_KEYS = Object.freeze(['schemaVersion', 'brandId', 'products']);
/** La carpeta de los archivos importados, dentro de src/data/, como la nombran los mensajes. */
export const IMPORTED_FOLDER = 'importado';
/**
 * El final del nombre del manifiesto que el importador escribe junto al archivo de cada marca
 * (`<brandId>.manifiesto.json`: qué fichas escribió y con qué huella). No es un archivo de fichas: ni la compilación
 * ni el validador lo leen.
 */
export const MANIFEST_SUFFIX = '.manifiesto.json';
/** Las claves de catalog.json: las categorías viven solo ahí. */
const CATALOG_KEYS = ['schemaVersion', 'categories', 'products'];

/** @param {unknown} value @returns {value is Record<string, any>} */
const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Un id que sirve para nombrar una ficha: minúsculas, cifras y guiones, como la dirección de su página. */
/** @param {unknown} value @returns {value is string} */
const isId = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
/** El nombre de un archivo sin su carpeta. @param {string} file */
const baseName = file => file.split(/[\\/]/).pop() ?? file;

/**
 * Cómo nombran los mensajes un archivo importado: `importado/<nombre>.json`, sin la carpeta del proyecto.
 * @param {string} file la ruta del archivo («src/data/importado/golden-eagle.json») o solo su nombre
 * @returns {string}
 */
export const importedFileLabel = file => `${IMPORTED_FOLDER}/${baseName(file)}`;

/**
 * De dónde viene una ficha importada de un catálogo unido: `{ file, index }` (el archivo y su posición dentro de él), o
 * `undefined` si la ficha es escrita a mano. Se busca por el id de la ficha y solo entre las claves propias de
 * `origins`: un id como «constructor» no encuentra nada que no sea suyo.
 * @param {unknown} catalog el catálogo unido (o uno sin `origins`: entonces todo es escrito a mano)
 * @param {unknown} product la ficha
 * @returns {{ file: string, index: number } | undefined}
 */
export function originOf(catalog, product) {
  const origins = isRecord(catalog) ? catalog.origins : undefined;
  const id = isRecord(product) ? product.id : undefined;
  if (!isRecord(origins) || typeof id !== 'string' || !Object.hasOwn(origins, id)) return undefined;
  const origin = origins[id];
  return isRecord(origin) && typeof origin.file === 'string' && Number.isInteger(origin.index) ? { file: origin.file, index: origin.index } : undefined;
}

/**
 * ¿La ficha viene de un archivo importado? Sin `origins` en el catálogo, ninguna lo es.
 * @param {unknown} catalog
 * @param {unknown} product
 * @returns {boolean}
 */
export const isImported = (catalog, product) => originOf(catalog, product) !== undefined;

/**
 * Cómo nombra un mensaje a la ficha que está en la posición `index` del catálogo: `products[3]` si es escrita a mano
 * (su posición en catalog.json, que es la misma en el catálogo unido) e `importado/golden-eagle.json: products[12]` si
 * es importada (su posición dentro de su archivo).
 * @param {unknown} catalog
 * @param {number} index
 * @returns {string}
 */
export function recordLabel(catalog, index) {
  const products = isRecord(catalog) && Array.isArray(catalog.products) ? catalog.products : [];
  const origin = originOf(catalog, products[index]);
  return origin ? `${importedFileLabel(origin.file)}: products[${origin.index}]` : `products[${index}]`;
}

/**
 * Une el catálogo escrito a mano con los archivos importados.
 *
 * Devuelve `catalog` con `schemaVersion` y `categories` de catalog.json, `products` (las escritas a mano en su orden y
 * después las importadas, por nombre de archivo comparado como texto y, dentro de cada archivo, en su orden) y
 * `origins` (`{ [id]: { file, index } }`, una entrada por ficha importada). Nada más se copia de ningún lado.
 *
 * `errors`, en español y con el archivo: un archivo que no es `{ schemaVersion: 1, brandId, products }` sin otra clave,
 * o cuyo nombre no es su `brandId` (de él no se une ninguna ficha); una ficha que no es un objeto, sin un id válido, de
 * otra marca o con un id que ya existe en catalog.json o en otra ficha importada (esa ficha no se une, así que `origins`
 * nunca tiene dos lecturas); y una clave de catalog.json que no es de un catálogo. Las demás reglas de cada ficha las
 * revisa `validateCatalog` sobre lo que se pudo unir.
 * @param {unknown} catalog el contenido de catalog.json
 * @param {readonly { file: string, data: unknown }[]} [files] cada archivo importado con su ruta, en cualquier orden
 * @returns {{ catalog: { schemaVersion: unknown, categories: unknown, products: unknown, origins: Record<string, { file: string, index: number }> }, errors: string[] }}
 */
export function mergeCatalog(catalog, files = []) {
  /** @type {string[]} */
  const errors = [];
  /** @type {Record<string, { file: string, index: number }>} */
  const origins = {};
  const source = isRecord(catalog) ? catalog : {};
  // `origins` lo escribe solo esta función: el de catalog.json (un catálogo unido guardado de nuevo, como lo hacen
  // algunas pruebas) no se lee, así que nunca hace pasar una ficha escrita a mano por importada.
  for (const key of Object.keys(source)) {
    if (!CATALOG_KEYS.includes(key) && key !== 'origins') errors.push(`catalog.json: la clave «${key}» no es de un catálogo; catalog.json lleva solo schemaVersion, categories y products.`);
  }
  // Sin una lista de fichas en catalog.json no se une nada: `validateCatalog` dice qué le falta al catálogo.
  if (!Array.isArray(source.products)) {
    return { catalog: { schemaVersion: source.schemaVersion, categories: source.categories, products: source.products, origins }, errors };
  }
  const products = [...source.products];
  // Id → dónde está, para decir con quién se repite: «catalog.json» o el archivo importado con su posición.
  /** @type {Map<string, string>} */
  const seen = new Map();
  for (const product of source.products) if (isRecord(product) && typeof product.id === 'string' && !seen.has(product.id)) seen.set(product.id, 'catalog.json');

  const ordered = [...files].sort((a, b) => {
    const [first, second] = [baseName(a.file), baseName(b.file)];
    return first < second ? -1 : first > second ? 1 : 0;
  });
  for (const { file, data } of ordered) {
    const label = importedFileLabel(file);
    const name = baseName(file).replace(/\.json$/, '');
    if (!isRecord(data)) {
      errors.push(`${label}: debe ser un objeto { "schemaVersion": 1, "brandId": "${name}", "products": [ … ] }; genera el archivo otra vez con el importador.`);
      continue;
    }
    const fileErrors = [];
    for (const key of Object.keys(data)) {
      if (!IMPORTED_FILE_KEYS.includes(key)) fileErrors.push(`${label}: la clave «${key}» no va en un archivo importado; lleva solo schemaVersion, brandId y products.`);
    }
    for (const key of IMPORTED_FILE_KEYS) if (!Object.hasOwn(data, key)) fileErrors.push(`${label}: falta la clave ${key}; un archivo importado lleva schemaVersion, brandId y products.`);
    if (Object.hasOwn(data, 'schemaVersion') && data.schemaVersion !== IMPORTED_SCHEMA_VERSION) fileErrors.push(`${label}: schemaVersion es ${JSON.stringify(data.schemaVersion)} y debe ser ${IMPORTED_SCHEMA_VERSION}.`);
    if (Object.hasOwn(data, 'brandId') && !isId(data.brandId)) {
      fileErrors.push(`${label}: brandId es ${JSON.stringify(data.brandId)} y debe ser el id de la marca, que es también el nombre del archivo («${name}»).`);
    } else if (Object.hasOwn(data, 'brandId') && data.brandId !== name) {
      fileErrors.push(`${label}: el brandId del archivo es "${data.brandId}"; el nombre de un archivo importado es su brandId (${importedFileLabel(`${data.brandId}.json`)}).`);
    }
    if (Object.hasOwn(data, 'products') && !Array.isArray(data.products)) fileErrors.push(`${label}: products debe ser una lista de fichas.`);
    if (fileErrors.length) {
      errors.push(...fileErrors);
      continue;
    }
    /** @type {unknown[]} */
    const records = data.products;
    records.forEach((record, index) => {
      const at = `${label}: products[${index}]`;
      if (!isRecord(record)) {
        errors.push(`${at}: debe ser un objeto con los campos de una ficha.`);
        return;
      }
      if (!isId(record.id)) {
        errors.push(`${at}: el id ${record.id === undefined ? 'falta' : `${JSON.stringify(record.id)} no es válido`}; una ficha lleva un id de minúsculas, cifras y guiones.`);
        return;
      }
      const named = `${at} (${record.id})`;
      if (record.brandId !== data.brandId) {
        const own = record.brandId === undefined ? 'no lleva brandId' : `su brandId es ${JSON.stringify(record.brandId)}`;
        errors.push(`${named}: ${own} y el del archivo es "${data.brandId}"; cada archivo lleva solo las fichas de su marca.`);
        return;
      }
      const other = seen.get(record.id);
      if (other === 'catalog.json') {
        errors.push(`${named}: ese id ya existe en catalog.json; un producto escrito a mano no se importa.`);
        return;
      }
      if (other !== undefined) {
        errors.push(`${named}: ese id ya existe en ${other}; cada ficha va una sola vez.`);
        return;
      }
      seen.set(record.id, at);
      origins[record.id] = { file, index };
      products.push(record);
    });
  }
  return { catalog: { schemaVersion: source.schemaVersion, categories: source.categories, products, origins }, errors };
}
