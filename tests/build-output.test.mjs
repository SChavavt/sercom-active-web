// Prueba de compilación: demuestra con Astro real que el archivo de ejemplos no llega a la salida de producción.
//
// Compila la sonda de tests/build-probe (páginas que imprimen todos los datos públicos, un archivo JSON y dos
// scripts de navegador) con la configuración real del proyecto, en carpetas temporales:
//   1. producción, sin la bandera y con un archivo .env que intenta activarla;
//   2. producción, con un valor no reconocido en la bandera;
//   3. vista previa, con el mismo lanzador que usa `npm run build:preview`;
//   4. el sitio real, en producción, con datos sintéticos: una copia temporal del proyecto (src/, public/, scripts/,
//      research/ y la configuración, con node_modules enlazado) cuyo src/data/catalog.json es un catálogo sintético
//      (fichas con normas, con foto y retiradas que se conocen de antemano, y marcas y categorías sin productos), cuya
//      carpeta src/data/importado/ lleva solo dos archivos importados sintéticos, escritos por la prueba con las
//      constantes del contrato, y cuya carpeta de fotos lleva solo la foto que usa ese catálogo. Es la forma de
//      compilar la ficha real (src/pages/productos/[id].astro) y la tarjeta (ProductCard) con datos que se conocen de
//      antemano, también con lo que solo trae una ficha importada (sin código, sin descripción, una variante cuya
//      etiqueta es su código, especificaciones, una etiqueta larga), sin depender de los datos del repositorio. El
//      segundo archivo lleva 49 fichas de otra marca en otra categoría: dos listados de dos páginas, para ver el
//      paginador, la frase del bloque de título y la barra lateral como los imprime el sitio. Se compila como
//      `npm run build`: los pasos de package.json, el validador primero;
//   5. la misma copia, en vista previa, como `npm run build:preview`;
//   6. el sitio real, en producción, con los datos del repositorio: las pruebas que lo leen valen para las fichas que
//      haya, sin nombrar ninguna.
// La copia se hace al empezar la prueba: un cambio en src/ (o uno hecho a propósito para ver fallar una prueba) llega a
// las compilaciones 4 y 5.
// La vista previa sirve de control: los mismos archivos sí contienen los ejemplos cuando la bandera está activa.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allElements, checkMarkup, hasClass, parseHtml, textOf } from '../scripts/check-markup.mjs';
import { CATALOG_FILE, IMPORTED_DIRECTORY, manifestFile } from '../scripts/catalog-files.mjs';
import { scanDist } from '../scripts/scan-dist.mjs';
import { PHOTO_FOLDER } from '../scripts/product-photos.mjs';
import { IMPORTED_FILE_KEYS, IMPORTED_SCHEMA_VERSION, mergeCatalog } from '../src/lib/catalog-merge.mjs';
import { validateCatalog } from '../src/lib/catalog-policy.mjs';
import { parseCatalogIndex } from '../src/lib/catalog-index.mjs';
import { PAGE_SIZE, pageCount } from '../src/lib/pagination.mjs';
import { matchesSearchText, SEARCH_PARAM, searchText } from '../src/lib/search.mjs';
import { importedManifest, listFiles, loadProjectData, publicCatalog, ROOT } from './helpers.mjs';

const PROBE = join(ROOT, 'tests', 'build-probe');
// --root es relativo a la carpeta del proyecto y --config es relativo a --root.
const PROBE_ARGS = ['--root', 'tests/build-probe', '--config', '../../astro.config.mjs'];
const MARKERS = /EJ-\d|marca de ejemplo|ejemplo-|de ejemplo/i;
const MISUSE_CHUNK = /^_astro\/script-con-datos\./;

const data = await loadProjectData();
// Lo que el catálogo real debe mostrar en cada compilación, derivado de los mismos datos: la sonda se compila con el
// catálogo del repositorio, sea cual sea.
const real = publicCatalog(data.catalog);
const listedIn = (html, attribute) => [...html.matchAll(new RegExp(`${attribute}="([^"]+)"`, 'g'))].map(match => match[1]);
// Las fichas salen en el orden del catálogo (el que revisa tests/site-data.test.mjs), no en el de los datos: aquí se
// compara qué fichas hay.
const sorted = list => [...list].sort();
// Los dieciséis ejemplos de los listados; el ejemplo retirado solo tiene su página informativa.
const listedExamples = data.examples.filter(example => example.retired !== true);
const retiredExamples = data.examples.filter(example => example.retired === true);
// Todo lo que identifica a un ejemplo: ids, nombres, códigos, códigos de variante y textos.
const fixtureTokens = [...new Set(data.examples.flatMap(example => [
  example.id, example.name, example.code, example.summary, ...example.characteristics, ...example.variants.map(variant => variant.code),
]))];

// Catálogo sintético de la compilación 4: las categorías del repositorio con «manos» y la categoría del listado de dos
// páginas (`PAGED_CATEGORY`) aprobadas, una ficha aprobada con tres normas (en un orden que no es el alfabético), otra
// aprobada sin normas, un retirado que fue público, con una norma y una foto en sus datos (su página no imprime ninguna
// de las dos), una aprobada con foto (para el crédito) y una aprobada desde un folleto sintético
// (`guante-con-folleto`, abajo). Fichas, códigos, normas y direcciones inventados.
const NORM_SOURCE = 'https://fabricante.example/ficha-sintetica-normas';
const NORMS = ['Norma sintética SONDA-C3', 'Norma sintética SONDA-A1', 'Norma sintética SONDA-B2'];
const RETIRED_NORM = 'Norma sintética SONDA-R9';
// Una ficha aprobada con foto: uno de los archivos de src/assets/productos/ y una página de origen inventada, en el
// sitio de la primera marca (la de las fichas sintéticas): el validador de la copia exige que la página de la foto sea
// del sitio de su fabricante en el registro.
const BRAND_SITE = data.brands[0].manufacturerLinks?.find(link => link.label === 'Sitio del fabricante')?.url;
assert.ok(BRAND_SITE, `la primera marca de brands.json (${data.brands[0].id}) debe tener su «Sitio del fabricante»: las fichas sintéticas con foto lo usan`);
const PHOTO = { file: 'msa-v-gard-cachucha.jpg', alt: 'Foto sintética de la prueba de compilación.', sourceUrl: `${new URL(BRAND_SITE).origin}/ficha-sintetica-foto`, usageConfirmed: true };
// Una ficha aprobada escrita desde un documento impreso de la primera marca: su fuente, su foto y su norma lo citan en
// lugar de una dirección. La copia del proyecto declara el documento en esa marca, en brands.json (`COPY_BRANDS`) y en el
// registro (`COPY_REGISTRY`). Nombre, foto, texto alternativo y norma inventados; la foto es otro de los archivos de
// src/assets/productos/.
const FOLLETO = 'Folleto sintético de la prueba de compilación (edición 1)';
// La foto de una ficha que viene de la página de una tienda (`via`): el crédito nombra la marca y la tienda.
const STORE_PHOTO = { file: 'msa-discovery-ii.jpg', alt: 'Foto sintética de una tienda en la prueba de compilación.', sourceUrl: 'https://tienda-sintetica.example/p/guante', via: 'Tienda Sintética', usageConfirmed: true };
const FOLLETO_PHOTO = { file: 'msa-v-form.jpg', alt: 'Otra foto sintética de la prueba de compilación.', document: FOLLETO, usageConfirmed: true };
const FOLLETO_NORM = 'Norma sintética SONDA-F7';
const COPY_BRANDS = data.brands.map((brand, index) => (index === 0 ? { ...brand, printedDocuments: [{ name: FOLLETO, date: '2026-11', language: 'en' }] } : brand));
const COPY_REGISTRY = { ...data.registry, sources: data.registry.sources.map(source => (source.entity_id === data.brands[0].id
  ? { ...source, resources: [...source.resources, { label: 'Folleto sintético', document: FOLLETO, type: 'printed_document', verification: 'sintético' }] }
  : source)) };
const synthetic = (id, change) => ({
  id, brandId: data.brands[0].id, model: `SONDA-${id.length}`, name: `Guante sintético ${id}`, categoryIds: ['manos'], status: 'approved',
  description: 'Guante sintético que solo existe en la prueba de la ficha.', saleUnit: 'par',
  characteristics: ['Dato sintético uno', 'Dato sintético dos', 'Dato sintético tres'],
  variants: [{ id: 'talla-8', label: 'Talla 8' }, { id: 'talla-9', label: 'Talla 9' }],
  documents: [{ label: 'Hoja de datos sintética', url: 'https://fabricante.example/hoja-sintetica' }],
  source: { url: 'https://fabricante.example/origen-sintetico', checkedOn: '2026-11-23' },
  approval: { by: 'Prueba de compilación', on: '2026-11-23', supplyConfirmed: true },
  ...change,
});
// La categoría del listado de dos páginas: la primera del repositorio que no es «manos».
const PAGED_CATEGORY = data.catalog.categories.find(category => category.id !== 'manos').id;
const normsCatalog = {
  ...data.catalog,
  categories: data.catalog.categories.map(category => (['manos', PAGED_CATEGORY].includes(category.id) ? { ...category, status: 'approved' } : category)),
  products: [
    synthetic('guante-con-normas', { standards: NORMS.map(text => ({ text, sourceUrl: NORM_SOURCE })) }),
    synthetic('guante-sin-normas', { model: 'SONDA-SIN' }),
    synthetic('guante-retirado-normas', { status: 'retired', model: 'SONDA-RET', image: PHOTO, standards: [{ text: RETIRED_NORM, sourceUrl: NORM_SOURCE }] }),
    synthetic('guante-con-foto', { model: 'SONDA-FOTO', image: PHOTO }),
    synthetic('guante-con-foto-tienda', { model: 'SONDA-TIENDA', image: STORE_PHOTO }),
    synthetic('guante-con-folleto', {
      model: 'SONDA-FOL', image: FOLLETO_PHOTO, standards: [{ text: FOLLETO_NORM, document: FOLLETO }],
      source: { document: FOLLETO, checkedOn: '2026-11-23' },
    }),
  ],
};

// El archivo importado sintético de la compilación 4, de la primera marca: cinco fichas aprobadas con lo que solo trae
// una ficha importada. Una sin modelo y otra sin descripción solo son válidas como importadas; el validador de las
// escritas a mano no se toca. Fichas, códigos, etiquetas y filas inventados.
const BRAND = data.brands[0];
const imported = (id, name, change) => ({
  id, brandId: BRAND.id, name, categoryIds: ['manos'], status: 'approved',
  description: 'Guante sintético importado que solo existe en la prueba de la ficha.',
  source: { url: 'https://fabricante.example/importado-sintetico', checkedOn: '2026-11-23' },
  approval: { by: 'Prueba de compilación', on: '2026-11-23', supplyConfirmed: true },
  ...change,
});
// Una etiqueta de 33 caracteres (la más larga que cabe en una celda de variante) y una de 34.
const LABEL_33 = 'Talla grande con puño largo sonda';
const LABEL_34 = 'Talla grande con puño largo, sonda';
const SPECIFICATIONS = [
  { name: 'Material', value: 'Nitrilo inventado para la sonda' },
  { name: 'Largo', value: '30 cm' },
  { name: 'Color', value: 'Azul de la sonda' },
];
// Sin `model`: la ficha no tiene código propio.
const NO_CODE = imported('importado-sin-codigo', 'Guante sintético importado sin código');
const VARIANTS = imported('importado-variantes', 'Guante sintético importado con variantes', {
  model: 'SONDA-VAR',
  variants: [
    // El importador escribe el código como etiqueta cuando la del fabricante no sirve.
    { id: 'prb-0001', label: 'PRB-0001', manufacturerCode: 'PRB-0001' },
    { id: 'talla-chica', label: 'Talla chica', manufacturerCode: 'PRB-0002' },
    { id: 'talla-grande', label: LABEL_33 },
  ],
});
const NO_DESCRIPTION = imported('importado-sin-descripcion', 'Guante sintético importado sin descripción', { model: 'SONDA-SDE' });
delete NO_DESCRIPTION.description;
const WITH_SPECIFICATIONS = imported('importado-especificaciones', 'Guante sintético importado con especificaciones', {
  model: 'SONDA-ESP',
  characteristics: ['Dato sintético importado uno', 'Dato sintético importado dos'],
  specifications: SPECIFICATIONS,
  standards: [{ text: 'Norma sintética PRUEBA-E4', sourceUrl: NORM_SOURCE }],
});
const LONG_LABEL = imported('importado-etiqueta-larga', 'Guante sintético importado con etiqueta larga', {
  model: 'SONDA-LAR',
  variants: [{ id: 'talla-larga', label: LABEL_34 }, { id: 'talla-9', label: 'Talla 9' }],
});
const IMPORTED_RECORDS = [NO_CODE, VARIANTS, NO_DESCRIPTION, WITH_SPECIFICATIONS, LONG_LABEL];
// El archivo, con las constantes del contrato: sus claves en su orden, la versión y la ruta de la carpeta.
const IMPORTED_DATA = Object.fromEntries(IMPORTED_FILE_KEYS.map(key => [key, { schemaVersion: IMPORTED_SCHEMA_VERSION, brandId: BRAND.id, products: IMPORTED_RECORDS }[key]]));
const IMPORTED_FILE = `${IMPORTED_DIRECTORY}/${BRAND.id}.json`;
// El segundo archivo importado sintético de la compilación 4, de la segunda marca: 49 fichas aprobadas en
// `PAGED_CATEGORY`, una más de las que caben en una página de un listado. Con él la copia compila dos listados de dos
// páginas, el de esa categoría y el de esa marca, y las pruebas ven el paginador, el bloque de título y la barra
// lateral como los imprime el sitio. Ninguna otra ficha sintética tiene esa categoría ni esa marca.
const PAGED_BRAND = data.brands[1];
const PAGED_RECORDS = Array.from({ length: 49 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');
  return {
    ...imported(`importado-pagina-${number}`, `Producto sintético importado ${number} del listado de dos páginas`, { model: `SONDA-P${number}` }),
    brandId: PAGED_BRAND.id, categoryIds: [PAGED_CATEGORY], description: 'Producto sintético que solo existe para llenar un listado de dos páginas.',
  };
});
const PAGED_DATA = Object.fromEntries(IMPORTED_FILE_KEYS.map(key => [key, { schemaVersion: IMPORTED_SCHEMA_VERSION, brandId: PAGED_BRAND.id, products: PAGED_RECORDS }[key]]));
const PAGED_FILE = `${IMPORTED_DIRECTORY}/${PAGED_BRAND.id}.json`;
/** Los dos archivos importados de la copia, como los lee la compilación. */
const IMPORTED_FILES = [{ file: IMPORTED_FILE, data: IMPORTED_DATA }, { file: PAGED_FILE, data: PAGED_DATA }];
// catalog.json de la copia: solo las claves de un catálogo escrito a mano.
const HAND_WRITTEN = { schemaVersion: normsCatalog.schemaVersion, categories: normsCatalog.categories, products: normsCatalog.products };

const astroPackage = new URL('../node_modules/astro/package.json', import.meta.url);
const { bin } = JSON.parse(await readFile(astroPackage, 'utf8'));
const astroBin = fileURLToPath(new URL(typeof bin === 'string' ? bin : bin.astro, astroPackage));

/** Ejecuta un comando de Node en la carpeta del proyecto (u otra) y devuelve su código de salida y lo que imprimió. */
function run(args, catalogPreview, cwd = ROOT) {
  const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' };
  delete env.CATALOG_PREVIEW;
  if (catalogPreview !== undefined) env.CATALOG_PREVIEW = catalogPreview;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.on('error', reject);
    child.on('exit', code => resolve({ code, output }));
  });
}

/** Lee todos los archivos de una carpeta compilada: ruta → contenido. */
async function readOutput(directory) {
  const files = new Map();
  for (const path of await listFiles(directory)) files.set(path, (await readFile(join(directory, ...path.split('/')))).toString('utf8'));
  return files;
}

/**
 * Los pasos de un script de package.json («npm run validate:catalog && astro build») como argumentos de Node, en su
 * orden: así la copia se compila con los mismos pasos que `npm run build` y `npm run build:preview`, sin npm.
 * @param {Record<string, string>} scripts @param {string} name
 * @returns {string[][]}
 */
function scriptSteps(scripts, name) {
  assert.equal(typeof scripts[name], 'string', `package.json no tiene el script «${name}»`);
  return scripts[name].split('&&').flatMap(step => {
    const [program, ...args] = step.trim().split(/\s+/);
    if (program === 'npm' && args[0] === 'run' && args.length === 2) return scriptSteps(scripts, args[1]);
    if (program === 'node') return [args];
    if (program === 'astro') return [[astroBin, ...args]];
    throw new Error(`package.json: la prueba no sabe ejecutar el paso «${step.trim()}» del script «${name}»`);
  });
}

/**
 * Compila la copia del proyecto `site` con un script de su package.json, con `--outDir` en el último paso. Se detiene
 * en el primer paso que falla, como `&&`.
 */
async function buildProject(site, name, outDir) {
  const { scripts } = JSON.parse(await readFile(join(site, 'package.json'), 'utf8'));
  const steps = scriptSteps(scripts, name);
  let output = '';
  for (const [index, args] of steps.entries()) {
    const result = await run(index === steps.length - 1 ? [...args, '--outDir', outDir] : args, undefined, site);
    output += result.output;
    if (result.code !== 0) return { code: result.code, output };
  }
  return { code: 0, output };
}

/**
 * Una copia del proyecto en `site` para compilarla con datos sintéticos: src/, public/, scripts/ (el validador),
 * research/ (el registro que lee el validador) y la configuración, con node_modules enlazado. Su catalog.json es
 * `HAND_WRITTEN`, su carpeta de importados lleva solo los dos de `IMPORTED_FILES` con su manifiesto (los .json que tenga el
 * repositorio no se copian; la nota LEEME.md sí, y no se lee) y su carpeta de fotos lleva solo las fotos que usa el catálogo sintético: el
 * validador rechaza un archivo que ninguna ficha aprobada usa, y las del repositorio, que pueden ser miles, no se copian.
 */
async function copyProject(site) {
  const photos = join(ROOT, ...PHOTO_FOLDER.split('/'));
  const importedFolder = join(ROOT, ...IMPORTED_DIRECTORY.split('/'));
  // Ni las fotos ni los archivos importados del repositorio: la copia lleva los suyos.
  const filter = source => !(dirname(source) === photos || (dirname(source) === importedFolder && source.endsWith('.json')));
  await mkdir(site, { recursive: true });
  for (const folder of ['src', 'public', 'scripts', 'research']) await cp(join(ROOT, folder), join(site, folder), { recursive: true, filter });
  for (const file of ['astro.config.mjs', 'package.json', 'tsconfig.json']) await cp(join(ROOT, file), join(site, file));
  await symlink(join(ROOT, 'node_modules'), join(site, 'node_modules'), 'junction');
  await writeFile(join(site, CATALOG_FILE), JSON.stringify(HAND_WRITTEN));
  // La primera marca declara el documento impreso que cita la ficha `guante-con-folleto`, en brands.json y en el registro.
  await writeFile(join(site, 'src', 'data', 'brands.json'), JSON.stringify(COPY_BRANDS));
  await writeFile(join(site, 'research', 'Sercom_Active_Fuentes_Catalogos.json'), JSON.stringify(COPY_REGISTRY));
  await mkdir(join(site, IMPORTED_DIRECTORY), { recursive: true });
  // Cada archivo con su manifiesto, escrito por la función del importador: el validador compara el archivo con él antes de compilar.
  for (const { file, data: content } of IMPORTED_FILES) {
    await writeFile(join(site, file), JSON.stringify(content));
    await writeFile(join(site, manifestFile(content.brandId)), importedManifest(content.brandId, JSON.parse(JSON.stringify(content)).products));
  }
  await mkdir(join(site, PHOTO_FOLDER), { recursive: true });
  for (const file of new Set(HAND_WRITTEN.products.map(product => product.image?.file).filter(Boolean))) await cp(join(photos, file), join(site, PHOTO_FOLDER, file));
}

let temporary;
let site;
const builds = {};

before(async () => {
  // Dentro del repositorio (tmp/, que git ignora) y no en la carpeta temporal del sistema: Astro mueve archivos de
  // .astro/ a la carpeta de salida con un rename, que falla (EXDEV) si las dos están en discos distintos, como en la
  // compilación de Vercel, donde /tmp es otro disco.
  await mkdir(join(ROOT, 'tmp'), { recursive: true });
  temporary = await mkdtemp(join(ROOT, 'tmp', 'sercom-sonda-'));
  // Trampa: un archivo .env que Vite sí lee, con la bandera activada. No debe cambiar el modo.
  await writeFile(join(PROBE, '.env'), 'CATALOG_PREVIEW=1\nPUBLIC_PROBE_ENV_FILE=leido\n');
  const plan = [
    ['production', [astroBin, 'build', ...PROBE_ARGS], undefined],
    ['malformed', [astroBin, 'build', ...PROBE_ARGS], 'si'],
    ['preview', ['scripts/catalog-preview.mjs', 'build', ...PROBE_ARGS], undefined],
  ];
  // 4 y 5: la copia del proyecto con el catálogo sintético y los archivos importados sintéticos, que deben ser válidos.
  assert.deepEqual(validateCatalog(normsCatalog, COPY_REGISTRY), [], 'el catálogo sintético debe ser válido');
  const merged = mergeCatalog(HAND_WRITTEN, IMPORTED_FILES);
  assert.deepEqual(merged.errors, [], 'los archivos importados sintéticos deben unirse');
  assert.deepEqual(validateCatalog(merged.catalog, COPY_REGISTRY), [], 'el catálogo sintético con los archivos importados debe ser válido');
  site = join(temporary, 'proyecto');
  await copyProject(site);
  // 6: el sitio real con los datos del repositorio.
  plan.push(['real', [astroBin, 'build'], undefined]);
  // Una tras otra: las tres primeras escriben en las mismas carpetas de trabajo de la sonda, y nunca dos a la vez.
  for (const [name, args, flag] of plan) {
    const directory = join(temporary, name);
    const result = await run([...args, '--outDir', directory], flag);
    assert.equal(result.code, 0, `la compilación «${name}» falló:\n${result.output}`);
    builds[name] = { directory, output: result.output, files: await readOutput(directory) };
  }
  for (const [name, script] of [['norms', 'build'], ['importedPreview', 'build:preview']]) {
    const directory = join(temporary, name);
    const result = await buildProject(site, script, directory);
    assert.equal(result.code, 0, `la compilación «${name}» de la copia del proyecto falló:\n${result.output}`);
    builds[name] = { directory, output: result.output, files: await readOutput(directory) };
  }
}, { timeout: 420_000 });

after(async () => {
  await Promise.all([
    temporary ? rm(temporary, { recursive: true, force: true }) : undefined,
    rm(join(PROBE, '.env'), { force: true }),
    rm(join(PROBE, '.astro'), { recursive: true, force: true }),
    rm(join(PROBE, 'node_modules'), { recursive: true, force: true }),
  ]);
});

test('producción: la sonda imprime exactamente las categorías y las fichas aprobadas, y ningún ejemplo', () => {
  const { files } = builds.production;
  const index = files.get('index.html');
  assert.match(index, /<body data-mode="production" data-env-file="leido">/);
  for (const brand of data.brands) assert.ok(index.includes(`<li data-brand="${brand.id}">${brand.name}</li>`), brand.id);
  // Nada sin aprobar llega a la salida: ni una categoría en borrador ni una ficha en borrador, en revisión o retirada.
  assert.deepEqual(listedIn(index, 'data-category'), real.approvedCategoryIds);
  assert.deepEqual(sorted(listedIn(index, 'data-product')), sorted(real.approvedProductIds));
  assert.deepEqual(listedIn(index, 'data-retired'), real.publicRetiredIds);
  const json = JSON.parse(files.get('datos.json'));
  assert.equal(json.mode, 'production');
  assert.deepEqual(sorted(json.products.map(product => product.id)), sorted(real.approvedProductIds));
  assert.ok(json.products.every(product => product.isExample === false));
  assert.deepEqual(json.retiredProducts.map(product => product.id), real.publicRetiredIds);
  assert.deepEqual(json.categories.map(category => category.id), real.approvedCategoryIds);
  assert.equal(json.brands.length, 18);
  // El script de la página trae la búsqueda y los enlaces, sin datos.
  const scripts = [...files.keys()].filter(path => path.endsWith('.js'));
  assert.ok(scripts.length >= 2, 'la sonda debe producir scripts de navegador');
  assert.ok(scripts.some(path => MISUSE_CHUNK.test(path)));
});

test('producción: el archivo de ejemplos no está en ningún HTML, script ni JSON', () => {
  const { files } = builds.production;
  assert.ok(files.size >= 5);
  for (const [path, content] of files) {
    assert.doesNotMatch(path, /ejemplo|example-products/i, 'nombre de archivo');
    for (const token of fixtureTokens) assert.ok(!content.includes(token), `${path} contiene «${token}»`);
    // Fuera del script que importa el módulo de datos (caso prohibido, ver la prueba siguiente), tampoco hay
    // ninguna de las marcas genéricas de ejemplo.
    if (!MISUSE_CHUNK.test(path)) assert.doesNotMatch(content, MARKERS, path);
  }
});

test('producción: un script de navegador que importa el módulo de datos no arrastra los ejemplos, y el escáner lo delata', async () => {
  const { files, directory } = builds.production;
  const [path, content] = [...files].find(([name]) => MISUSE_CHUNK.test(name));
  // El script lleva catalog.json completo (por eso está prohibido), pero no el archivo de ejemplos.
  assert.ok(content.includes('schemaVersion'));
  for (const token of fixtureTokens) assert.ok(!content.includes(token), token);
  const { findings } = await scanDist(directory, { data });
  const flagged = findings.filter(finding => finding.level === 'FAIL' && finding.file === path).map(finding => finding.id);
  assert.ok(flagged.includes('R-RULE-13'), 'el escáner debe señalar los datos internos en el script');
  // Los demás archivos de la sonda no tienen ningún hallazgo de ejemplos.
  assert.deepEqual(findings.filter(finding => finding.id === 'R-RULE-03' && finding.file !== path), []);
});

test('un archivo .env o un valor no reconocido no activan la vista previa', () => {
  // La compilación de producción leyó el .env de la sonda (data-env-file="leido") y aun así fue producción.
  assert.doesNotMatch(builds.production.output, /Vista previa de diseño/);
  const { files, output } = builds.malformed;
  assert.match(output, /CATALOG_PREVIEW="si" no es un valor reconocido/);
  assert.match(files.get('index.html'), /<body data-mode="production"/);
  assert.equal(JSON.parse(files.get('datos.json')).mode, 'production');
  for (const [path, content] of files) for (const token of fixtureTokens) assert.ok(!content.includes(token), `${path} contiene «${token}»`);
});

test('vista previa (control): los mismos archivos sí contienen los dieciséis ejemplos y el retirado, cada uno en su lista', () => {
  const { files, output } = builds.preview;
  assert.match(output, /Vista previa de diseño \(CATALOG_PREVIEW\)/);
  const index = files.get('index.html');
  assert.match(index, /<body data-mode="preview"/);
  assert.equal(index.match(/data-product="ejemplo-/g).length, 16);
  assert.equal(index.match(/data-category="/g).length, 10);
  for (const example of listedExamples) {
    for (const token of [example.id, example.name, example.code, ...example.variants.map(variant => variant.code)]) assert.ok(index.includes(token), token);
  }
  // El ejemplo retirado solo está en su lista, con solo lo que lo identifica.
  assert.equal(retiredExamples.length, 1);
  assert.deepEqual(listedIn(index, 'data-retired'), [...real.publicRetiredIds, ...retiredExamples.map(example => example.id)]);
  for (const example of retiredExamples) {
    assert.ok(!index.includes(`data-product="${example.id}"`), example.id);
    for (const token of [example.name, example.code]) assert.ok(index.includes(token), token);
    for (const variant of example.variants) assert.ok(!index.includes(variant.code), variant.code);
  }
  const json = JSON.parse(files.get('datos.json'));
  assert.equal(json.mode, 'preview');
  // Las fichas aprobadas del catálogo real van primero (en el orden del catálogo); después, los ejemplos, en el suyo.
  const realCount = real.approvedProductIds.length;
  assert.deepEqual(sorted(json.products.slice(0, realCount).map(product => product.id)), sorted(real.approvedProductIds));
  assert.deepEqual(json.products.slice(realCount).map(product => product.id), listedExamples.map(example => example.id));
  const exampleProducts = json.products.filter(product => product.isExample === true);
  assert.deepEqual(exampleProducts.map(product => product.id), listedExamples.map(example => example.id));
  assert.deepEqual(json.retiredProducts.filter(product => product.isExample === true).map(product => [product.id, product.isExample, product.brandId, Object.keys(product).length]), retiredExamples.map(example => [example.id, true, null, 9]));
  assert.deepEqual(json.retiredProducts.filter(product => product.isExample !== true).map(product => product.id), real.publicRetiredIds);
  assert.ok(exampleProducts.every(product => product.brandId === null));
  // Cada ejemplo llega con su marca de ejemplo, sin cambiarla.
  assert.deepEqual(exampleProducts.map(product => product.brandName), listedExamples.map(example => example.brandName));
  assert.deepEqual([...new Set(exampleProducts.map(product => product.brandName))], ['Marca de ejemplo', 'Marca de ejemplo Beta', 'Marca de ejemplo Gamma']);
  assert.equal(json.categories.length, 10);
  // Con la bandera activa, el script que importa el módulo de datos sí carga el archivo de ejemplos:
  // es la rama que la compilación de producción elimina.
  const scripts = [...files].filter(([path]) => path.endsWith('.js'));
  for (const example of data.examples) assert.ok(scripts.some(([, content]) => content.includes(example.code)), example.code);
});

test('vista previa: la búsqueda del navegador sobre el índice compilado del catálogo da los productos esperados', () => {
  // El mismo camino que el script del catálogo: el índice publicado (/catalogo/indice.json de la copia del proyecto en
  // vista previa), leído con parseCatalogIndex, el texto de búsqueda de cada entrada (searchText) y la consulta leída de
  // la dirección con URLSearchParams. Lo esperado está escrito a mano.
  const index = parseCatalogIndex(builds.importedPreview.files.get('catalogo/indice.json'));
  assert.ok(index.ok, index.reason);
  // Solo los ejemplos: lo esperado es de ellos, y las fichas que haya no lo cambian.
  const exampleIds = new Set(listedExamples.map(example => example.id));
  const cards = index.products.filter(product => exampleIds.has(product.id)).map(product => ({ id: product.id, search: searchText(product) }));
  assert.equal(cards.length, 16);
  const found = location => cards.filter(card => matchesSearchText(card.search, new URL(location, 'https://sitio.example/').searchParams.get(SEARCH_PARAM))).map(card => card.id);
  const all = listedExamples.map(example => example.id);
  const expectations = [
    ['/catalogo/', all],
    ['/catalogo/?q=', all],
    ['/catalogo/?q=guante', ['ejemplo-guante-recubierto', 'ejemplo-guante-de-nitrilo', 'ejemplo-guante-de-carnaza']],
    ['/catalogo/?q=guantes', ['ejemplo-guante-recubierto', 'ejemplo-guante-de-nitrilo', 'ejemplo-guante-de-carnaza']],
    ['/catalogo/?q=GUANTE+recubierto', ['ejemplo-guante-recubierto']],
    ['/catalogo/?q=gafas', ['ejemplo-lente-de-seguridad']],
    ['/catalogo/?q=arnes', ['ejemplo-arnes-de-cuerpo-completo']],
    ['/catalogo/?q=EJ-1001', ['ejemplo-guante-recubierto']],
    ['/catalogo/?q=ej1001', ['ejemplo-guante-recubierto']],
    ['/catalogo/?q=ej%201001', ['ejemplo-guante-recubierto']],
    ['/catalogo/?q=EJ-8001-27', ['ejemplo-bota-con-casquillo']],
    ['/catalogo/?q=ARN%C3%89S', ['ejemplo-arnes-de-cuerpo-completo']],
    ['/catalogo/?q=se%C3%B1alizaci%C3%B3n', ['ejemplo-cono-de-71-cm']],
    ['/catalogo/?q=senalizacion', ['ejemplo-cono-de-71-cm']],
    ['/catalogo/?q=casco%20cachucha', ['ejemplo-casco-tipo-cachucha']],
    ['/catalogo/?q=EJ-4002', ['ejemplo-respirador-desechable']],
    ['/catalogo/?q=casco+EJ-1001', []],
    ['/catalogo/?q=zzzz', []],
  ];
  for (const [location, expected] of expectations) assert.deepEqual(found(location), expected, location);
});

test('la sonda dibuja una foto local con el mismo componente que las fichas: un solo <img> en WebP con los anchos de su lugar, sizes, medidas y alt', () => {
  const { files } = builds.production;
  const html = files.get('foto/index.html');
  assert.ok(html, 'la sonda debe tener la página de la foto');
  const block = id => html.match(new RegExp(`<div id="${id}">([\\s\\S]*?)</div>`))[1];
  const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
  const entries = srcset => srcset.split(',').map(entry => entry.trim().split(/\s+/));
  // Las imágenes sintéticas: 1200 × 900, más ancha que el archivo más ancho que se publica; 700 × 525, que cambia 1000
  // por 700 en la ficha; 400 × 600, que cambia 640 por 400 en los dos lugares, y 999 × 1000, cuyo alto no es entero en
  // 320 ni en 640 px (los archivos de la tarjeta deben ser los de la ficha). La tarjeta nombra 320 y 640, la ficha
  // 320, 640 y 1000, y lo que pasa del ancho del archivo se cambia por ese ancho. `sizes`: el ancho que ocupa la foto
  // contenida en el marco de cada lugar (en la ficha en celular, el marco de 4:3 de todo el ancho menos 20 px de
  // relleno a cada lado, medido en el navegador).
  // Tarjeta de una lista, 4:3 (la foto de 1200 × 900 y la de 700 × 525): el alto de la caja por 4/3 en cada rango, con
  // la barra de 17 px descontada desde 700 px (src/lib/photo-sizes.mjs). La de 400 × 600 (2/3) y la de 999 × 1000, igual.
  // Hasta 437 px de ventana la caja mide 127 px de alto (el marco de la tarjeta de celular no baja de 143): la de 4:3
  // ocupa el ancho de la caja mientras es menor que 127 × 4/3 = 169.33 (hasta 426 px) y 169.3 después; la de 2/3,
  // 84.6, y la de 999 × 1000, 126.8.
  const cardSizes = '(max-width: 426px) calc(50vw - 44px), (max-width: 437px) 169.3px, (max-width: 699px) calc(50vw - 49.4px), (max-width: 1099px) calc(50vw - 85.2px), (max-width: 1359px) calc(25vw - 87px), (max-width: 1456px) calc(25vw - 101.6px), 262.6px';
  // Ficha, 4:3: todo el ancho en celular y el alto de la caja por 4/3 en tableta y en computadora.
  const pageSizes = '(max-width: 699px) calc(88.88vw - 67.6px), (max-width: 881px) calc(45.33vw - 53.4px), (max-width: 1099px) 346.5px, (max-width: 1359px) calc(58.33vw - 146.7px), (max-width: 1456px) calc(58.33vw - 174.7px), 675.3px';
  const cases = [
    ['tarjeta', 'card', 'foto-sintetica', ['320w', '640w'], ['1200', '900'], cardSizes],
    ['ficha', 'page', 'foto-sintetica', ['320w', '640w', '1000w'], ['1200', '900'], pageSizes],
    ['tarjeta-700', 'card', 'foto-sintetica-700', ['320w', '640w'], ['700', '525'], cardSizes],
    ['ficha-700', 'page', 'foto-sintetica-700', ['320w', '640w', '700w'], ['700', '525'], pageSizes],
    ['tarjeta-400', 'card', 'foto-sintetica-400', ['320w', '400w'], ['400', '600'], '(max-width: 437px) 84.6px, (max-width: 699px) calc(25vw - 24.7px), (max-width: 1099px) calc(25vw - 42.6px), (max-width: 1359px) calc(12.5vw - 43.5px), (max-width: 1456px) calc(12.5vw - 50.8px), 131.3px'],
    ['ficha-400', 'page', 'foto-sintetica-400', ['320w', '400w'], ['400', '600'], '(max-width: 699px) calc(44.44vw - 33.8px), (max-width: 881px) calc(22.66vw - 26.7px), (max-width: 1099px) 173.2px, (max-width: 1359px) calc(29.16vw - 73.4px), (max-width: 1456px) calc(29.16vw - 87.4px), 337.6px'],
    ['tarjeta-999', 'card', 'foto-sintetica-999', ['320w', '640w'], ['999', '1000'], '(max-width: 341px) calc(50vw - 44px), (max-width: 437px) 126.8px, (max-width: 699px) calc(37.46vw - 37px), (max-width: 1099px) calc(37.46vw - 63.9px), (max-width: 1359px) calc(18.73vw - 65.2px), (max-width: 1456px) calc(18.73vw - 76.2px), 196.8px'],
    ['ficha-999', 'page', 'foto-sintetica-999', ['320w', '640w', '999w'], ['999', '1000'], '(max-width: 699px) calc(66.6vw - 50.7px), (max-width: 881px) calc(33.96vw - 40px), (max-width: 1099px) 259.6px, (max-width: 1359px) calc(43.7vw - 109.9px), (max-width: 1456px) calc(43.7vw - 130.9px), 505.9px'],
  ];
  const published = new Map();
  for (const [id, place, stem, widths, [width, height], sizes] of cases) {
    const markup = block(id).trim();
    // Un solo <img>: sin <picture> ni <source>, sin un segundo formato.
    assert.doesNotMatch(markup, /<picture|<source/, id);
    assert.equal(markup.match(/<img\b/g)?.length, 1, id);
    assert.match(markup, /^<img\b[^>]*>$/, id);
    const list = entries(attribute(markup, 'srcset'));
    assert.deepEqual(list.map(([, descriptor]) => descriptor), widths, id);
    for (const [url] of list) {
      assert.match(url, new RegExp(`^/_astro/${stem}\\.[\\w-]+\\.webp$`), `${id} ${url}`);
      assert.ok(files.has(url.slice(1)), `${id}: falta ${url}`);
      published.set(url, stem);
    }
    // `src` es el archivo más ancho de su lista, no otro.
    assert.equal(attribute(markup, 'src'), list.at(-1)[0], id);
    assert.equal(attribute(markup, 'sizes'), sizes, id);
    // Medidas del archivo (no las del archivo convertido), texto alternativo, clase del lugar y carga.
    assert.equal(attribute(markup, 'width'), width, id);
    assert.equal(attribute(markup, 'height'), height, id);
    assert.equal(attribute(markup, 'alt'), 'Foto sintética de la sonda', id);
    assert.equal(attribute(markup, 'class'), place === 'card' ? 'product__img' : 'producto__img', id);
    assert.equal(attribute(markup, 'decoding'), 'async', id);
    assert.equal(attribute(markup, 'loading'), place === 'card' ? 'lazy' : 'eager', id);
    assert.equal(attribute(markup, 'fetchpriority'), place === 'card' ? undefined : 'high', id);
  }
  // La tarjeta y la ficha comparten archivos: de cada foto, la salida tiene exactamente los de la ficha, todos WebP,
  // y ninguno más (ni otro formato, ni otro ancho, ni el original).
  for (const [stem, count] of [['foto-sintetica', 3], ['foto-sintetica-700', 3], ['foto-sintetica-400', 2], ['foto-sintetica-999', 3]]) {
    const output = [...files.keys()].filter(path => path.startsWith(`_astro/${stem}.`));
    assert.equal(output.length, count, `${stem}: ${output.join(', ')}`);
    assert.ok(output.every(path => path.endsWith('.webp') && published.has(`/${path}`)), `${stem}: ${output.join(', ')}`);
  }
  // Una foto por dirección: un <img> con la dirección tal cual, sus medidas, y sin decirle al otro servidor de qué página viene.
  const remote = block('direccion').trim();
  assert.doesNotMatch(remote, /<picture|<source/);
  assert.equal(attribute(remote, 'src'), 'https://fotos.sonda.invalid/foto.jpg');
  assert.equal(attribute(remote, 'width'), '1600');
  assert.equal(attribute(remote, 'height'), '1200');
  assert.equal(attribute(remote, 'alt'), 'Foto de la sonda por dirección');
  assert.equal(attribute(remote, 'referrerpolicy'), 'no-referrer');
  assert.equal(attribute(remote, 'loading'), 'lazy');
  assert.equal(attribute(remote, 'decoding'), 'async');
  // La compilación no descarga la dirección.
  assert.ok(![...files.keys()].some(path => path.includes('sonda.invalid') || /^_astro\/foto\./.test(path)));
});

test('vista previa (control): el escáner en modo producción detecta los ejemplos en HTML, JSON y scripts', async () => {
  const { findings } = await scanDist(builds.preview.directory, { data });
  const leaked = new Set(findings.filter(finding => finding.level === 'FAIL' && finding.id === 'R-RULE-03').map(finding => finding.file));
  assert.ok(leaked.has('index.html'));
  assert.ok(leaked.has('datos.json'));
  assert.ok([...leaked].some(path => path.endsWith('.js')));
});

test('la ficha real muestra sus normas en «Normas», después de «Características» y antes de «Variantes», y en ningún otro lugar', () => {
  const { files } = builds.norms;
  const page = files.get('productos/guante-con-normas/index.html');
  assert.ok(page, 'la ficha con normas debe compilarse');
  const heading = title => page.indexOf(`>${title}</h2>`);
  assert.ok(heading('Características') > 0 && heading('Características') < heading('Normas') && heading('Normas') < heading('Variantes'), 'orden de los bloques');
  // Una fila por norma, con su texto y en el orden de los datos, y la nota debajo.
  const block = page.match(/<section[^>]*aria-labelledby="normas-title"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
  const list = block.match(/<ul class="producto__norms"[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? '';
  assert.deepEqual([...list.matchAll(/<li class="producto__norm"[^>]*>([^<]*)<\/li>/g)].map(match => match[1]), NORMS);
  assert.ok(block.indexOf('Según la información publicada por el fabricante.') > block.indexOf('</ul>'), 'la nota va debajo de la lista');
  assert.ok(!block.includes(NORM_SOURCE) && !page.includes(NORM_SOURCE), 'la dirección de la norma no se publica');
  // Fuera de su lista, ninguna norma: ni en el título, ni en la descripción, ni en el índice de «Mi cotización», ni en
  // ninguna otra página (tarjetas, el índice del catálogo, la página del retirado), ni en un script o un JSON.
  // Se busca la parte inventada de cada norma sin distinguir mayúsculas: el texto de búsqueda va en minúsculas y sin acentos.
  const anyNorm = /SONDA-(?:C3|A1|B2|R9)/i;
  assert.doesNotMatch(page.replace(list, ''), anyNorm, 'la ficha muestra una norma fuera de «Normas»');
  for (const [path, content] of files) if (path !== 'productos/guante-con-normas/index.html') assert.doesNotMatch(content, anyNorm, path);
  for (const part of [/<title>[^<]*<\/title>/, /<meta name="description"[^>]*>/, /<script type="application\/json" data-quote-index[^>]*>[^<]*<\/script>/]) {
    assert.match(page, part);
    assert.ok(!NORMS.some(norm => page.match(part)[0].includes(norm)), String(part));
  }
  // Lo que se revisa existe: las dos fichas en el índice del catálogo (lo que lee la búsqueda), la tarjeta de la ficha
  // con normas en «Más productos» de otra ficha (cuál, lo decide el orden del listado) y la página del retirado.
  const catalogIndex = parseCatalogIndex(files.get('catalogo/indice.json'));
  assert.ok(catalogIndex.ok, catalogIndex.reason);
  for (const id of ['guante-con-normas', 'guante-sin-normas']) assert.ok(catalogIndex.products.some(product => product.id === id), `el índice del catálogo lleva ${id}`);
  const otherPages = [...files].filter(([path]) => /^productos\/[^/]+\/index\.html$/.test(path) && path !== 'productos/guante-con-normas/index.html');
  assert.ok(otherPages.some(([, content]) => content.includes('href="/productos/guante-con-normas/"')), 'alguna otra ficha muestra la tarjeta de la ficha con normas');
  const retired = files.get('productos/guante-retirado-normas/index.html');
  assert.ok(retired && !retired.includes('normas-title'), 'la página del retirado no lleva «Normas»');
});

// Las páginas de las marcas, la sección de catálogos de /marcas/, la banda del catálogo y el crédito de la foto, en la
// compilación del sitio real (la 4). Lo esperado se lee aquí de src/data/brands.json y del catálogo sintético, sin las
// funciones ni los componentes que se revisan.
const SITE_LABEL = 'Sitio del fabricante';
const unescape = text => text.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>');
/** Los enlaces que abren otra pestaña de un trozo de HTML, en orden: destino, texto que se ve, detalle y texto oculto. */
const externalLinks = (html, detailClass) => [...html.matchAll(/<a ([^>]*\btarget="_blank"[^>]*)>([\s\S]*?)<\/a>/g)].map(([, attributes, inner]) => ({
  href: unescape(attributes.match(/\bhref="([^"]*)"/)?.[1] ?? ''),
  label: unescape(inner.replace(/^<span>/, '').split('<')[0]),
  detail: unescape(inner.match(new RegExp(`<span class="${detailClass} t-small">([^<]*)</span>`))?.[1] ?? '') || null,
  hidden: [...inner.matchAll(/<span class="vh">([^<]*)<\/span>/g)].map(match => unescape(match[1])).join(''),
}));
/**
 * Lo que el detalle de un PDF debe decir, de los datos: «Edición {edición}» (la edición tal cual si ya empieza con la
 * palabra «edición») y el tamaño, unidos con « · », o nada.
 */
const expectedDetail = link => {
  const edition = link.edition === undefined ? undefined : /^edición(?![\p{L}\p{N}])/iu.test(link.edition) ? link.edition : `Edición ${link.edition}`;
  const parts = [edition, link.megabytes === undefined ? undefined : `${link.megabytes} MB`].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
};
const assertDetail = (row, link, where) => assert.equal(row.detail, expectedDetail(link), `${where}: el detalle`);

test('la página de cada marca imprime una fila por enlace del fabricante, en el orden de los datos, con su dirección y el detalle del PDF', () => {
  const { files } = builds.norms;
  let withDetail = 0;
  for (const brand of data.brands) {
    const page = files.get(`marcas/${brand.id}/index.html`);
    assert.ok(page, `la página de ${brand.id} debe compilarse`);
    const rows = externalLinks(page, 'catalog-brand__detail');
    assert.deepEqual(rows.map(row => [row.label, row.href]), brand.manufacturerLinks.map(link => [link.label, link.url]), brand.id);
    brand.manufacturerLinks.forEach((link, index) => {
      assertDetail(rows[index], link, `${brand.id} ${link.label}`);
      assert.match(rows[index].hidden, /\(se abre en otra pestaña\)/, `${brand.id} ${link.label}`);
      if (expectedDetail(link)) withDetail += 1;
    });
  }
  assert.ok(withDetail >= 1, 'algún PDF de los datos debe llevar edición o tamaño para que esta prueba tenga sentido');
});

test('/marcas/#catalogos lista exactamente las marcas con un catálogo en PDF o en línea, en el orden de los datos, sin «Sitio del fabricante»', () => {
  const page = builds.norms.files.get('marcas/index.html');
  const section = page.match(/<section[^>]*\bid="catalogos"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
  assert.ok(section, 'la sección #catalogos debe existir');
  const expected = data.brands.map(brand => ({ brand, links: brand.manufacturerLinks.filter(link => link.label !== SITE_LABEL) })).filter(entry => entry.links.length > 0);
  assert.ok(expected.length >= 2, 'los datos deben tener varias marcas con catálogo para que esta prueba tenga sentido');
  const rows = section.split(/<li class="catalog-sources__row\b/).slice(1);
  assert.deepEqual(rows.map(row => {
    const [, href, name] = row.match(/class="catalog-sources__name" href="([^"]*)">([^<]*)<\/a>/) ?? [];
    return [unescape(name ?? ''), href];
  }), expected.map(({ brand }) => [brand.name, `/marcas/${brand.id}/`]));
  rows.forEach((row, index) => {
    const { brand, links } = expected[index];
    // Cada enlace va en su párrafo, con el detalle del PDF al lado (fuera del enlace).
    const found = row.split('<p class="catalog-sources__link">').slice(1).map(paragraph => ({
      ...externalLinks(paragraph, 'ninguno')[0],
      detail: unescape(paragraph.match(/<span class="catalog-sources__detail t-small">([^<]*)<\/span>/)?.[1] ?? '') || null,
    }));
    assert.deepEqual(found.map(link => [link.label, link.href]), links.map(link => [link.label, link.url]), brand.id);
    // Su nombre accesible, entero en aria-label: la etiqueta, la marca y que abre otra pestaña.
    const labels = row.split('<p class="catalog-sources__link">').slice(1).map(paragraph => unescape(paragraph.match(/<a [^>]*\baria-label="([^"]*)"/)?.[1] ?? ''));
    assert.deepEqual(labels, links.map(link => `${link.label}, ${brand.name} (se abre en otra pestaña)`), brand.id);
    links.forEach((link, position) => assertDetail(found[position], link, `/marcas/ ${brand.id} ${link.label}`));
  });
  assert.ok(!section.includes(SITE_LABEL), 'la sección no lista el sitio del fabricante');
});

test('la banda del catálogo enlaza /marcas/#catalogos en /catalogo/ y en una categoría; /marcas/ no imprime ese enlace', () => {
  const { files } = builds.norms;
  assert.ok(data.brands.some(brand => brand.manufacturerLinks.some(link => link.label !== SITE_LABEL)), 'alguna marca tiene catálogo');
  const bandLink = /<a class="band__link" href="\/marcas\/#catalogos">/;
  for (const path of ['catalogo/index.html', 'categorias/manos/index.html']) {
    assert.ok(files.get(path), `${path} debe compilarse`);
    assert.match(files.get(path), bandLink, path);
  }
  assert.doesNotMatch(files.get('marcas/index.html'), /class="band__link"/);
});

test('una ficha aprobada con foto imprime el crédito hacia su página de origen; sin foto, retirada o en una tarjeta, no hay crédito', () => {
  const { files } = builds.norms;
  const page = files.get('productos/guante-con-foto/index.html');
  assert.ok(page, 'la ficha con foto debe compilarse');
  const credit = page.match(/<figcaption class="producto__credit[^"]*">([\s\S]*?)<\/figcaption>/)?.[1] ?? '';
  const [link] = externalLinks(credit, 'ninguno');
  assert.ok(link, 'el crédito lleva un enlace que abre otra pestaña');
  assert.equal(link.href, PHOTO.sourceUrl);
  const tag = credit.match(/<a [^>]*>/)[0];
  assert.match(tag, /\btarget="_blank"/);
  assert.ok((tag.match(/\brel="([^"]*)"/)?.[1] ?? '').split(/\s+/).includes('noopener'), tag);
  assert.match(link.hidden, /\(se abre en otra pestaña\)/);
  // Sin foto (el pictograma de la categoría), retirada, o en una tarjeta: ni el crédito ni la dirección.
  for (const path of ['productos/guante-con-normas/index.html', 'productos/guante-sin-normas/index.html', 'productos/guante-retirado-normas/index.html', 'catalogo/index.html', 'categorias/manos/index.html']) {
    const other = files.get(path);
    assert.ok(other, `${path} debe compilarse`);
    assert.doesNotMatch(other, /producto__credit/, path);
    assert.ok(!other.includes(PHOTO.sourceUrl), path);
  }
  assert.ok(files.get('productos/guante-con-normas/index.html').includes('producto__plate'), 'la ficha sin foto muestra el pictograma');
  assert.ok(files.get('catalogo/index.html').includes('guante-con-foto'), 'el catálogo muestra la tarjeta de la ficha con foto');
});

test('una foto que viene de la página de una tienda dice «Foto: marca, vía tienda» y enlaza la página de la tienda en otra pestaña', () => {
  const { files } = builds.norms;
  const page = files.get('productos/guante-con-foto-tienda/index.html');
  assert.ok(page, 'la ficha con la foto de una tienda debe compilarse');
  const credit = page.match(/<figcaption class="producto__credit[^"]*">([\s\S]*?)<\/figcaption>/)?.[1] ?? '';
  const links = externalLinks(credit, 'ninguno');
  assert.equal(links.length, 1, credit);
  assert.equal(links[0].href, STORE_PHOTO.sourceUrl);
  assert.equal(links[0].hidden, `Foto de ${data.brands[0].name}, vía , página de la tienda (se abre en otra pestaña)`);
  // Lo que se ve: la marca y la tienda; lo que oye un lector de pantalla: el nombre del enlace, sin repetir «Foto:».
  const shown = unescape(credit.replace(/<span class="vh">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
  assert.equal(shown, `Foto: ${data.brands[0].name}, vía Tienda Sintética`);
  assert.match(credit, /<span aria-hidden="true">Foto: [^<]*, vía <\/span>/);
  const tag = credit.match(/<a [^>]*>/)[0];
  assert.ok((tag.match(/\brel="([^"]*)"/)?.[1] ?? '').split(/\s+/).includes('noopener'), tag);
});

test('una ficha desde un documento impreso lo nombra como texto, en el crédito de la foto y en una nota al final; la página de su marca también, sin enlace', () => {
  const { files } = builds.norms;
  const page = files.get('productos/guante-con-folleto/index.html');
  assert.ok(page, 'la ficha desde el folleto debe compilarse');
  const credit = page.match(/<figcaption class="producto__credit[^"]*">([\s\S]*?)<\/figcaption>/)?.[1];
  assert.ok(credit !== undefined, 'la ficha desde el folleto lleva el crédito de la foto');
  assert.doesNotMatch(credit, /<a\b/, 'el crédito no enlaza nada');
  assert.equal(unescape(credit.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim(), `Foto: ${data.brands[0].name} · ${FOLLETO}`);
  // La nota «Fuente: …», con el nombre del documento como texto, después de «Documentación»; ya no es una fila de datos.
  // La ficha con su fuente en una página no la lleva.
  assert.equal(page.split(`Fuente: ${FOLLETO}.`).length, 2, 'la ficha nombra su fuente una vez');
  assert.ok(page.indexOf(`Fuente: ${FOLLETO}.`) > page.indexOf('id="documentacion-title"'), 'después de «Documentación»');
  assert.doesNotMatch(page, /<dt class="data__key label">Fuente<\/dt>/);
  assert.doesNotMatch(files.get('productos/guante-con-foto/index.html'), /Fuente: /);
  // El documento está en inglés: lo que la ficha copia de él lleva su idioma; la que sale de una página, no.
  assert.match(page, /<ol class="producto__list" lang="en">/);
  assert.doesNotMatch(files.get('productos/guante-con-foto/index.html'), / lang="en"/);
  // La norma se publica con su texto; el documento no se enlaza en ningún lugar de la ficha.
  assert.ok(page.includes(FOLLETO_NORM), 'la norma de la ficha desde el folleto');
  for (const [, attributes, inner] of page.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)) assert.ok(!unescape(`${attributes} ${inner}`).includes(FOLLETO), `un enlace nombra el documento: ${attributes}`);
  // La página de la marca lo nombra en su columna, como texto, después de sus enlaces del fabricante.
  const brandPage = files.get(`marcas/${data.brands[0].id}/index.html`);
  const named = brandPage.match(/<p>Fuente de las fichas<span class="catalog-brand__detail t-small">([^<]*)<\/span><\/p>/);
  assert.ok(named, 'la página de la marca nombra el documento');
  assert.equal(unescape(named[1]), FOLLETO);
  assert.ok(brandPage.indexOf(named[0]) > brandPage.lastIndexOf(data.brands[0].manufacturerLinks.at(-1).url.replaceAll('&', '&amp;')), 'después de los enlaces del fabricante');
  for (const [, attributes, inner] of brandPage.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)) assert.ok(!unescape(`${attributes} ${inner}`).includes(FOLLETO), `un enlace nombra el documento: ${attributes}`);
  // Las demás marcas no declaran ninguno.
  for (const brand of data.brands.slice(1).filter(entry => !(entry.printedDocuments ?? []).length)) assert.doesNotMatch(files.get(`marcas/${brand.id}/index.html`), /Fuente de las fichas/, brand.id);
});

// Una marca o una categoría sin productos no promete que lleguen: no dice que se están cargando ni «Mientras tanto».
test('ninguna página de producción dice «Estamos cargando» ni «Mientras tanto»; una marca o una categoría sin productos dice que no están en este catálogo', () => {
  for (const name of ['norms', 'real']) {
    for (const [path, content] of builds[name].files) if (path.endsWith('.html')) assert.doesNotMatch(content, /Estamos cargando|Mientras tanto/, `${name}: ${path}`);
  }
  // En la compilación 4 solo las dos primeras marcas, «manos» y la categoría del listado de dos páginas tienen fichas
  // aprobadas: las demás páginas muestran el estado vacío.
  const { files } = builds.norms;
  const empty = page => ({
    title: page.match(/<h2 class="empty__title">([^<]*)<\/h2>/)?.[1],
    text: page.match(/<p class="empty__text">([^<]*)<\/p>/)?.[1],
  });
  const approved = mergeCatalog(HAND_WRITTEN, IMPORTED_FILES).catalog.products.filter(product => product.status === 'approved');
  const brandsWithProducts = new Set(approved.map(product => product.brandId));
  assert.deepEqual([...brandsWithProducts].sort(), [BRAND.id, PAGED_BRAND.id].sort());
  const emptyBrands = data.brands.filter(brand => !brandsWithProducts.has(brand.id));
  assert.ok(emptyBrands.some(brand => brand.manufacturerLinks.some(link => link.label !== SITE_LABEL)) && emptyBrands.some(brand => brand.manufacturerLinks.every(link => link.label === SITE_LABEL)),
    'debe haber marcas sin productos con catálogo y sin él para que esta prueba tenga sentido');
  for (const brand of emptyBrands) {
    const hasCatalog = brand.manufacturerLinks.some(link => link.label !== SITE_LABEL);
    assert.deepEqual(empty(files.get(`marcas/${brand.id}/index.html`)), {
      title: 'Los productos de esta marca no están en este catálogo.',
      text: hasCatalog ? 'Consulta el catálogo del fabricante y dinos qué modelo necesitas: te ayudamos a cotizarlo.' : 'Dinos qué necesitas y te ayudamos a cotizarlo.',
    }, brand.id);
  }
  const emptyCategories = normsCatalog.categories.filter(category => category.status === 'approved' && !['manos', PAGED_CATEGORY].includes(category.id));
  assert.ok(emptyCategories.length > 0);
  assert.ok(emptyCategories.every(category => approved.every(product => !product.categoryIds.includes(category.id))));
  for (const category of emptyCategories) {
    assert.deepEqual(empty(files.get(`categorias/${category.id}/index.html`)), {
      title: 'Los productos de esta categoría no están en este catálogo.',
      text: 'Dinos qué necesitas y te ayudamos a cotizarlo.',
    }, category.id);
  }
});

// «Más productos…» de cada ficha, en la compilación del sitio real (la 5), para las fichas que haya: lo esperado sale
// de los datos y no nombra ninguna.
const productsOf = page => [...(page.match(/<section class="section" aria-labelledby="mas-title">([\s\S]*?)<\/section>/)?.[1] ?? '')
  .matchAll(/<article class="product\b[^"]*">[\s\S]*?href="\/productos\/([^/"]+)\/"/g)].map(match => match[1]);
const moreTitle = page => page.match(/<h2 class="sec-head__title t-h2" id="mas-title">([^<]*)<\/h2>/)?.[1];

test('«Más productos de esta categoría» lista solo productos de la categoría de la ficha, primero los que la tienen como primera', () => {
  const { files } = builds.real;
  const approved = new Set(real.approvedCategoryIds);
  const firstPublic = product => product.categoryIds.find(id => approved.has(id));
  const byId = new Map(real.approvedProducts.map(product => [product.id, product]));
  let checked = 0;
  for (const product of real.approvedProducts) {
    const page = files.get(`productos/${product.id}/index.html`);
    assert.ok(page, product.id);
    const category = firstPublic(product);
    const others = real.approvedProducts.filter(other => other.id !== product.id && other.categoryIds.includes(category));
    const cards = productsOf(page);
    if (others.length === 0) {
      assert.equal(moreTitle(page), 'Más productos del catálogo', product.id);
      continue;
    }
    checked += 1;
    assert.equal(moreTitle(page), 'Más productos de esta categoría', product.id);
    assert.equal(cards.length, Math.min(4, others.length), `${product.id}: número de tarjetas`);
    assert.ok(!cards.includes(product.id), `${product.id}: la ficha no se lista a sí misma`);
    assert.equal(new Set(cards).size, cards.length, `${product.id}: sin repetir`);
    for (const id of cards) assert.ok(byId.get(id)?.categoryIds.includes(category), `${product.id}: ${id} no es de ${category}`);
    const own = cards.map(id => byId.get(id).categoryIds[0] === category);
    assert.ok(own.indexOf(false) === -1 || own.lastIndexOf(true) < own.indexOf(false), `${product.id}: los de primera categoría ${category} van primero (${cards.join(', ')})`);
  }
  assert.ok(checked > 0, 'alguna ficha debe compartir su categoría para que esta prueba tenga sentido');
});

// La línea «Variante (talla o color)» de los mensajes directos de cada ficha (las dos acciones de la ficha y «Cotizar»
// de su tarjeta), en la compilación del sitio real (la 5), para las fichas que haya.
const VARIANT_LINE = 'Variante (talla o color): ';
const variantLineOf = href => {
  const text = href.startsWith('mailto:') ? decodeURIComponent(href.match(/[?&]body=([^&]*)/)?.[1] ?? '') : new URL(href).searchParams.get('text') ?? '';
  return text.split(/\r?\n/).find(line => line.startsWith(VARIANT_LINE));
};

test('el mensaje directo de una ficha con una sola variante la nombra; con ninguna o con varias, la línea va vacía', () => {
  const { files } = builds.real;
  // El catálogo va en páginas de 48: con las fichas importadas, la tarjeta de una ficha puede estar en /catalogo/pagina/{n}/.
  const catalogPage = [...files.keys()].filter(path => /^catalogo\/(?:pagina\/\d+\/)?index\.html$/.test(path)).map(path => files.get(path)).join('\n');
  const counts = { one: 0, other: 0 };
  for (const product of real.approvedProducts) {
    const page = files.get(`productos/${product.id}/index.html`);
    const direct = [...page.matchAll(/<a [^>]*\bhref="([^"]*)"[^>]*\bdata-quote-direct\b/g)].map(match => unescape(match[1]));
    // «Cotizar este producto» y «Cotizar por correo», y con el mismo mensaje el WhatsApp y el correo del encabezado y el
    // WhatsApp de la barra fija del celular: seis enlaces, dos direcciones.
    assert.equal(direct.length, 6, `${product.id}: los enlaces con el mensaje de la ficha`);
    const [whatsapp, mail] = [direct.filter(href => href.startsWith('https://wa.me/')), direct.filter(href => href.startsWith('mailto:'))];
    assert.deepEqual([whatsapp.length, mail.length, new Set(whatsapp).size, new Set(mail).size], [4, 2, 1, 1], product.id);
    const card = catalogPage.match(new RegExp(`href="/productos/${product.id}/"[\\s\\S]*?<a class="product__action product__action--quote" href="([^"]*)"`))?.[1];
    assert.ok(card, `${product.id}: su tarjeta en el catálogo`);
    const variants = product.variants ?? [];
    let expected = VARIANT_LINE;
    if (variants.length === 1) {
      const [{ label, manufacturerCode }] = variants;
      expected += manufacturerCode && manufacturerCode !== label ? `${label} (${manufacturerCode})` : label;
      counts.one += 1;
    } else counts.other += 1;
    for (const [where, href] of [['WhatsApp', whatsapp[0]], ['correo', mail[0]], ['tarjeta', unescape(card)]]) {
      assert.equal(variantLineOf(href), expected, `${product.id}, ${where}`);
    }
  }
  assert.ok(counts.one > 0 && counts.other > 0, 'debe haber fichas con una variante y con otro número para que esta prueba tenga sentido');
});

/**
 * «Más productos…» de cada ficha y de cada retirado de una compilación, comparado con las categorías de los datos (no
 * con la regla que elige): bajo «Más productos de esta categoría», cada tarjeta es de un producto que tiene la primera
 * categoría pública de la ficha, las que tienen esa categoría como primera van antes que las demás, ninguna es el
 * producto mismo ni se repite, y hay tantas como el menor entre cuatro y los otros productos listados con esa categoría.
 * Sin otro producto en esa categoría, la sección es «Más productos del catálogo». Devuelve cuántas fichas revisó.
 */
function assertMoreProducts(files, catalog) {
  const publicCategories = new Set(catalog.categories.filter(category => category.status === 'approved').map(category => category.id));
  const byId = new Map(catalog.products.map(product => [product.id, product]));
  const listed = catalog.products.filter(product => product.status === 'approved');
  const firstPublic = product => product.categoryIds.find(id => publicCategories.has(id));
  let checked = 0;
  for (const [path, html] of files) {
    const id = path.match(/^productos\/([^/]+)\/index\.html$/)?.[1];
    if (!id) continue;
    const product = byId.get(id);
    assert.ok(product, `${path}: la ficha no está en los datos`);
    const category = firstPublic(product);
    const section = html.match(/<section class="section" aria-labelledby="mas-title">([\s\S]*?)<\/section>/)?.[1] ?? '';
    const heading = section.match(/id="mas-title">([^<]*)</)?.[1];
    const cards = [...section.matchAll(/product__action--sheet" href="\/productos\/([^/"]+)\/"/g)].map(match => match[1]);
    const others = category ? listed.filter(other => other.id !== id && other.categoryIds.includes(category)) : [];
    if (others.length === 0) {
      assert.notEqual(heading, 'Más productos de esta categoría', `${path}: ningún otro producto tiene su categoría`);
      continue;
    }
    checked += 1;
    assert.equal(heading, 'Más productos de esta categoría', path);
    assert.equal(cards.length, Math.min(4, others.length), `${path}: ${cards.join(', ')}`);
    assert.equal(new Set(cards).size, cards.length, `${path}: una tarjeta repetida`);
    assert.ok(!cards.includes(id), `${path}: la ficha se muestra a sí misma`);
    for (const card of cards) assert.ok(byId.get(card)?.categoryIds.includes(category), `${path}: «${card}» no tiene la categoría «${category}»`);
    const own = cards.map(card => firstPublic(byId.get(card)) === category);
    assert.ok(own.every((value, index) => index === 0 || value <= own[index - 1]), `${path}: una tarjeta de otra primera categoría va antes que una de «${category}»`);
  }
  return checked;
}

test('«Más productos de esta categoría» de cada ficha y del retirado muestra solo productos de su primera categoría, los de esa categoría primero', () => {
  const { catalog } = mergeCatalog(HAND_WRITTEN, IMPORTED_FILES);
  const checked = assertMoreProducts(builds.norms.files, catalog);
  // Las cinco fichas y el retirado del catálogo sintético y las cinco fichas importadas del primer archivo tienen otro
  // producto en «manos»; las 49 del segundo archivo, otro en su categoría.
  assert.equal(checked, 11 + 49);
  assert.ok(builds.norms.files.get('productos/guante-retirado-normas/index.html').includes('href="/productos/guante-con-normas/"'));
});

// --- La ficha y la tarjeta con lo que solo trae una ficha importada (compilaciones 4 y 5, la copia del proyecto) ------

/** Los elementos de una página compilada, leídos con el analizador de scripts/check-markup.mjs. */
function pageElements(build, path) {
  const html = builds[build].files.get(path);
  assert.ok(html, `compilación «${build}»: falta la página ${path}`);
  return allElements(parseHtml(html).root);
}
const withClass = (elements, name) => elements.filter(element => hasClass(element, name));
/** La tarjeta (article.product) cuyo «Ver ficha» lleva a la ficha `id`. */
const cardOf = (elements, id) => elements.find(element => element.name === 'article' && hasClass(element, 'product')
  && allElements(element).some(link => link.name === 'a' && hasClass(link, 'product__action--sheet') && link.attributes.get('href') === `/productos/${id}/`));
/** El texto del mensaje de un enlace de WhatsApp. */
const whatsappText = link => new URL(link.attributes.get('href') ?? '').searchParams.get('text') ?? '';
const pathOf = record => `productos/${record.id}/index.html`;

test('una ficha importada sin código: su página no lleva la fila «Código», su tarjeta muestra la marca sola y «Cotizar» nombra la marca y el producto', () => {
  const path = pathOf(NO_CODE);
  const elements = pageElements('norms', path);
  const keys = withClass(elements, 'data__key').map(textOf);
  assert.deepEqual(keys, ['Marca'], `${path}: la ficha de un producto sin código lleva las filas ${keys.map(key => `«${key}»`).join(', ')}; sin código no va la fila «Código»`);
  assert.deepEqual(withClass(elements, 'producto__code'), [], `${path}: la ficha de un producto sin código lleva un elemento de código`);
  // El mensaje de «Cotizar este producto» y el de «Cotizar» de cada tarjeta: «Marca (Nombre)», sin paréntesis vacíos.
  const product = `\nProducto: ${BRAND.name} (${NO_CODE.name})\n`;
  const direct = elements.find(element => element.name === 'a' && element.attributes.has('data-quote-direct') && (element.attributes.get('href') ?? '').startsWith('https://wa.me/'));
  assert.ok(direct && whatsappText(direct).includes(product), `${path}: el mensaje de «Cotizar este producto» no dice «${product.trim()}»: ${direct && whatsappText(direct)}`);
  for (const listing of ['catalogo/index.html', 'categorias/manos/index.html']) {
    const card = cardOf(pageElements('norms', listing), NO_CODE.id);
    assert.ok(card, `${listing}: falta la tarjeta de ${NO_CODE.id}`);
    const [meta] = withClass(allElements(card), 'product__meta');
    assert.equal(textOf(meta), BRAND.name, `${listing}: la tarjeta de ${NO_CODE.id}, sin código, debe mostrar la marca sola y muestra «${textOf(meta)}»`);
    const extra = allElements(meta).filter(element => hasClass(element, 'sep') || hasClass(element, 't-code'));
    assert.deepEqual(extra.map(element => element.attributes.get('class')), [], `${listing}: la tarjeta de ${NO_CODE.id}, sin código, lleva un separador o un elemento de código`);
    const quote = allElements(card).find(element => element.name === 'a' && hasClass(element, 'product__action--quote'));
    const text = quote ? whatsappText(quote) : '';
    assert.ok(text.includes(product), `${listing}: el mensaje de «Cotizar» de ${NO_CODE.id} no dice «${product.trim()}»: ${text}`);
    assert.doesNotMatch(text, /\(\s*\)/, `${listing}: el mensaje de «Cotizar» de ${NO_CODE.id} lleva paréntesis vacíos`);
  }
});

test('cada variante muestra su código una vez: la que lleva su código como etiqueta, sin elemento de código; la de otro código, las dos cosas; la que no tiene, su etiqueta sola', () => {
  const path = pathOf(VARIANTS);
  const chips = withClass(pageElements('norms', path), 'producto__chip');
  const read = chip => {
    const inside = allElements(chip);
    const codes = withClass(inside, 'producto__chip-code');
    return [withClass(inside, 'producto__chip-label').map(textOf).join(' | '), codes.length ? codes.map(textOf).join(' | ') : null];
  };
  assert.deepEqual(chips.map(read), [['PRB-0001', null], ['Talla chica', 'Código PRB-0002'], [LABEL_33, null]],
    `${path}: cada variante, [etiqueta, código]; la variante cuya etiqueta es su código no lleva elemento de código`);
  const [first] = chips;
  assert.equal(textOf(first).split('PRB-0001').length - 1, 1, `${path}: la variante cuya etiqueta es su código lo imprime ${textOf(first).split('PRB-0001').length - 1} veces`);
});

test('una ficha importada sin descripción se describe con sus propios datos y no imprime un resumen vacío', () => {
  const path = pathOf(NO_DESCRIPTION);
  const elements = pageElements('norms', path);
  const meta = elements.filter(element => element.name === 'meta' && element.attributes.get('name') === 'description');
  const hands = data.catalog.categories.find(category => category.id === 'manos').name;
  assert.deepEqual(meta.map(element => element.attributes.get('content')), [`${NO_DESCRIPTION.name} · ${BRAND.name} SONDA-SDE · ${hands}. Cotízalo con ${data.business.name}, atención comercial en Puebla.`],
    `${path}: la ficha sin descripción debe decir su nombre, su marca, su código y su categoría en <meta name="description">`);
  assert.deepEqual(withClass(elements, 'producto__summary').map(textOf), [], `${path}: la ficha sin descripción imprime un resumen`);
});

test('«Especificaciones» va después de «Características» y antes de «Normas», con sus filas en el orden de los datos', () => {
  const path = pathOf(WITH_SPECIFICATIONS);
  const elements = pageElements('norms', path);
  assert.deepEqual(withClass(elements, 'producto__part-title').map(textOf), ['Características', 'Especificaciones', 'Normas', 'Documentación'], `${path}: los bloques de la ficha, en su orden`);
  const rows = withClass(elements, 'producto__spec').map(row => {
    const inside = allElements(row);
    return { name: textOf(inside.find(element => element.name === 'dt') ?? row), value: textOf(inside.find(element => element.name === 'dd') ?? row) };
  });
  assert.deepEqual(rows, SPECIFICATIONS, `${path}: las filas de «Especificaciones», con su nombre y su valor, en el orden de los datos`);
  assert.equal(withClass(elements, 'producto__specs').length, 1, `${path}: una sola lista de especificaciones`);
});

test('una ficha sin especificaciones no imprime el bloque «Especificaciones»: ni su título ni su lista', () => {
  // Tres importadas sin `specifications` y una escrita a mano, que nunca las lleva.
  for (const record of [NO_CODE, VARIANTS, NO_DESCRIPTION, { id: 'guante-con-normas' }]) {
    const path = pathOf(record);
    const elements = pageElements('norms', path);
    const titles = withClass(elements, 'producto__part-title').map(textOf);
    assert.ok(titles.length === 0 || !titles.includes('Especificaciones'), `${path}: la ficha no tiene especificaciones y lleva el título «Especificaciones» (${titles.join(', ')})`);
    assert.deepEqual(elements.filter(element => element.attributes.get('id') === 'especificaciones-title').map(textOf), [], `${path}: el título del bloque`);
    assert.equal(withClass(elements, 'producto__specs').length, 0, `${path}: la lista del bloque (dl.producto__specs)`);
    assert.equal(withClass(elements, 'producto__spec').length, 0, `${path}: una fila de especificación`);
  }
});

test('una etiqueta de variante de 34 caracteres pone las variantes en filas; con etiquetas de 33 o menos van en celdas', () => {
  assert.equal([...LABEL_33].length, 33);
  assert.equal([...LABEL_34].length, 34);
  for (const [record, rows] of [[LONG_LABEL, true], [VARIANTS, false]]) {
    const path = pathOf(record);
    const [list] = withClass(pageElements('norms', path), 'producto__chips');
    assert.ok(list, `${path}: falta la lista de variantes`);
    assert.equal(hasClass(list, 'producto__chips--rows'), rows,
      `${path}: con su etiqueta más larga de ${Math.max(...record.variants.map(variant => [...variant.label].length))} caracteres, las variantes ${rows ? 'van' : 'no van'} en filas (producto__chips--rows)`);
  }
});

// --- La compilación lee los archivos importados (src/lib/site-data.mjs carga la carpeta con import.meta.glob) ---------

test('cada ficha importada aprobada tiene su página en producción y en vista previa, y está en su categoría, su marca y el catálogo', () => {
  const approved = IMPORTED_RECORDS.filter(record => record.status === 'approved');
  assert.match(builds.importedPreview.output, /Vista previa de diseño \(CATALOG_PREVIEW\)/, 'la compilación «importedPreview» es la vista previa');
  assert.equal(approved.length, 5);
  for (const build of ['norms', 'importedPreview']) {
    for (const record of approved) {
      assert.ok(builds[build].files.has(pathOf(record)), `compilación «${build}»: falta la página ${pathOf(record)} de la ficha importada ${record.id}; la compilación no leyó ${IMPORTED_FILE}`);
      for (const listing of ['catalogo/index.html', `categorias/${record.categoryIds[0]}/index.html`, `marcas/${record.brandId}/index.html`]) {
        assert.ok(cardOf(pageElements(build, listing), record.id), `compilación «${build}»: ${listing} no muestra la tarjeta de la ficha importada ${record.id}`);
      }
    }
  }
});

// --- Un listado de dos páginas compilado de verdad (las 49 fichas del segundo archivo importado) ----------------------

/** Los dos listados de 49 productos de la copia: el de la categoría y el de la marca del segundo archivo. */
const PAGED_LISTINGS = [`categorias/${PAGED_CATEGORY}/`, `marcas/${PAGED_BRAND.id}/`];
/** Las fichas de la retícula de un listado (ul.catalog-grid__list), por la dirección del «Ver ficha» de cada tarjeta. */
const gridProducts = elements => {
  const grid = elements.find(element => element.name === 'ul' && hasClass(element, 'catalog-grid__list'));
  return grid ? allElements(grid).filter(element => element.name === 'a' && hasClass(element, 'product__action--sheet')).map(link => link.attributes.get('href')) : [];
};

test('un listado de 49 productos sale en dos páginas, de 48 y de 1, cada una con su paginador y su frase; la página 2 repite la frase en el bloque de título', () => {
  const { files } = builds.norms;
  const sentences = ['Página 1 de 2 · productos 1 a 48 de 49', 'Página 2 de 2 · producto 49 de 49'];
  for (const base of PAGED_LISTINGS) {
    assert.ok(!files.has(`${base}pagina/1/index.html`), `${base}: la página 1 es la dirección del listado`);
    assert.ok(!files.has(`${base}pagina/3/index.html`), `${base}: no hay página 3`);
    const pages = [pageElements('norms', `${base}index.html`), pageElements('norms', `${base}pagina/2/index.html`)];
    const shown = pages.map(gridProducts);
    assert.deepEqual(shown.map(list => list.length), [48, 1], `${base}: tarjetas en cada página`);
    assert.deepEqual([...shown[0], ...shown[1]].sort(), PAGED_RECORDS.map(record => `/productos/${record.id}/`).sort(), `${base}: las 49 fichas, cada una una vez`);
    pages.forEach((elements, index) => {
      const where = `${base}, página ${index + 1}`;
      const pagers = elements.filter(element => element.name === 'nav' && hasClass(element, 'pager'));
      assert.equal(pagers.length, 1, `${where}: un paginador`);
      const inside = allElements(pagers[0]);
      assert.deepEqual(withClass(inside, 'pager__status').map(textOf), [sentences[index]], `${where}: la frase del paginador`);
      const current = inside.filter(element => element.attributes.has('aria-current'));
      assert.deepEqual(current.map(element => [element.attributes.get('aria-current'), textOf(element)]), [['page', `Página ${index + 1}`]], `${where}: el número actual del paginador`);
      const step = rel => inside.filter(element => element.name === 'a' && element.attributes.get('rel') === rel).map(element => element.attributes.get('href'));
      assert.deepEqual(step('prev'), index === 1 ? [`/${base}`] : [], `${where}: «Anterior»`);
      assert.deepEqual(step('next'), index === 0 ? [`/${base}pagina/2/`] : [], `${where}: «Siguiente»`);
      const [head] = elements.filter(element => element.name === 'section' && hasClass(element, 'page-head'));
      assert.ok(head, `${where}: el bloque de título`);
      const said = allElements(head).filter(element => element.name === 'p').map(textOf);
      assert.equal(said.includes(sentences[index]), index === 1, `${where}: el bloque de título ${index === 1 ? 'no dice' : 'dice'} la frase del paginador (${said.join(' | ')})`);
    });
  }
});

test('en un listado de dos páginas la barra lateral marca la fila del listado: la página en la página 1 y la sección en la 2, y la fila lleva a la página 1', () => {
  for (const build of ['norms', 'importedPreview']) {
    for (const base of PAGED_LISTINGS) {
      for (const [path, mark] of [[`${base}index.html`, 'page'], [`${base}pagina/2/index.html`, 'true']]) {
        const links = pageElements(build, path).filter(element => element.name === 'a' && hasClass(element, 'catalog-nav__link'));
        const marked = links.filter(link => link.attributes.has('aria-current')).map(link => [link.attributes.get('href'), link.attributes.get('aria-current')]);
        // La barra se imprime dos veces, para computadora y para celular: la fila del listado va marcada en las dos.
        assert.deepEqual(marked, [[`/${base}`, mark], [`/${base}`, mark]], `compilación «${build}», ${path}: las filas marcadas de la barra lateral, [dirección, aria-current]`);
      }
    }
  }
});

test('una categoría lista las marcas que tiene, y una marca sus categorías, de la que más productos a la que menos, con ese número y los dos filtros del catálogo; las demás marcas de la barra lateral, con su total', () => {
  const build = 'norms';
  const index = parseCatalogIndex(builds[build].files.get('catalogo/indice.json'));
  assert.ok(index.ok, index.reason);
  const { products } = index;
  const byName = (a, b) => a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' }) || (a.id < b.id ? -1 : 1);
  /** `entries` de más a menos productos según `count`, y por nombre con el mismo número. */
  const sorted = (entries, count) => [...entries].sort((a, b) => count(b.id) - count(a.id) || byName(a, b));
  const spoken = n => `${n.toLocaleString('en-US')} ${n === 1 ? 'producto' : 'productos'}`;
  /** Los enlaces de una parte de la página, visibles y plegados, en su orden: [dirección, nombre accesible]. */
  const linksOf = part => allElements(part).filter(element => element.name === 'a').map(link => [(link.attributes.get('href') ?? '').replaceAll('&amp;', '&'), link.attributes.get('aria-label') ?? textOf(link)]);
  // La forma de computadora de la barra (.catalog-nav__groups): sus grupos, por título.
  const groupsOf = path => {
    const groups = pageElements(build, path).find(element => hasClass(element, 'catalog-nav__groups'));
    assert.ok(groups, `${path}: la barra lateral`);
    return new Map(allElements(groups).filter(element => hasClass(element, 'catalog-nav__group')).map(group => [textOf(allElements(group).find(element => element.name === 'h2')), linksOf(group)]));
  };

  const categories = data.catalog.categories.filter(category => products.some(product => product.categoryIds.includes(category.id)));
  assert.ok(categories.length >= 1, 'la copia tiene categorías con productos');
  let narrowed = 0;
  for (const category of categories) {
    const path = `categorias/${category.id}/index.html`;
    const inIt = products.filter(product => product.categoryIds.includes(category.id));
    const count = id => inIt.filter(product => product.brandId === id).length;
    const wanted = sorted(data.brands.filter(brand => count(brand.id) > 0), count)
      .map(brand => [`/catalogo/?categoria=${category.id}&marca=${brand.id}`, `${brand.name}, ${spoken(count(brand.id))}`]);
    narrowed += wanted.length;
    const groups = groupsOf(path);
    assert.deepEqual(groups.get('Marcas en esta categoría') ?? [], wanted, `${path}: las marcas de la barra lateral`);
    assert.ok((groups.get('Categorías') ?? []).some(([href]) => href === `/categorias/${category.id}/`), `${path}: «Categorías» sigue llevando a cada categoría`);
    // La lista de arriba (R-CAT-05), igual que la barra; solo en la página 1.
    const elements = pageElements(build, path);
    const strip = elements.find(element => hasClass(element, 'catalog-related__list'));
    assert.deepEqual(strip ? linksOf(strip) : [], wanted.map(([href, name]) => [href, name.replace(', ', ' ')]), `${path}: «Marcas en esta categoría»`);
    // El total de la categoría, junto a su título.
    assert.deepEqual(elements.filter(element => hasClass(element, 'page-head__count')).map(textOf), [spoken(inIt.length)], `${path}: el total bajo el título`);
  }
  assert.ok(narrowed > 0, 'la copia tiene marcas en sus categorías');

  const total = id => products.filter(product => product.brandId === id).length;
  for (const { id } of [PAGED_BRAND, BRAND]) {
    const path = `marcas/${id}/index.html`;
    if (!builds[build].files.has(path) || total(id) === 0) continue;
    const count = category => products.filter(product => product.brandId === id && product.categoryIds.includes(category)).length;
    const groups = groupsOf(path);
    const names = new Map(products.flatMap(product => product.categoryIds.map((category, at) => [category, product.categoryNames[at]])));
    assert.deepEqual(groups.get('Categorías de esta marca'), sorted([...names].map(([category, name]) => ({ id: category, name })).filter(category => count(category.id) > 0), count)
      .map(category => [`/catalogo/?categoria=${category.id}&marca=${id}`, `${category.name}, ${spoken(count(category.id))}`]), `${path}: las categorías de la barra lateral`);
    // «Marcas» sigue llevando a cada marca, en el orden del catálogo completo. La propia nunca queda plegada: si estaba
    // después de la octava, se muestra justo después de las visibles.
    const order = sorted(data.brands, total).map(brand => `/marcas/${brand.id}/`);
    const own = `/marcas/${id}/`;
    const visible = order.slice(0, 8);
    assert.deepEqual((groups.get('Marcas') ?? []).map(([href]) => href), visible.includes(own) ? order : [...visible, own, ...order.slice(8).filter(href => href !== own)], `${path}: las marcas de la barra lateral`);
    assert.deepEqual(pageElements(build, path).filter(element => hasClass(element, 'page-head__count')).map(textOf), [spoken(total(id))], `${path}: el total bajo el título`);
  }
});

test('el catálogo de la copia sale en páginas de 48 con su índice: cada página lleva su tramo del índice, sin data-search, con la plantilla de los resultados', () => {
  for (const build of ['norms', 'importedPreview']) {
    const { files } = builds[build];
    const index = parseCatalogIndex(files.get('catalogo/indice.json'));
    assert.ok(index.ok, `compilación «${build}»: ${index.reason}`);
    // El índice lleva exactamente las fichas publicadas (una página de producto sin el aviso de retirado).
    const fichas = [...files].filter(([path, html]) => /^productos\/[^/]+\/index\.html$/.test(path) && !html.includes('producto__retired')).map(([path]) => `/${path.replace(/index\.html$/, '')}`);
    assert.deepEqual(index.products.map(product => product.url).sort(), fichas.sort(), `compilación «${build}»: el índice y las fichas`);
    const count = pageCount(index.products.length);
    assert.ok(count >= 2, `compilación «${build}»: la copia tiene más de 48 fichas (${index.products.length})`);
    assert.ok(!files.has('catalogo/pagina/1/index.html') && !files.has(`catalogo/pagina/${count + 1}/index.html`), `compilación «${build}»: las páginas van de la 1 (/catalogo/) a la ${count}`);
    const firstTitle = parseHtml(files.get('catalogo/index.html')).root;
    const titleOf = root => allElements(root).find(element => element.name === 'title')?.text.join('');
    for (let page = 1; page <= count; page += 1) {
      const path = page === 1 ? 'catalogo/index.html' : `catalogo/pagina/${page}/index.html`;
      const html = files.get(path);
      assert.ok(html, `compilación «${build}»: falta ${path}`);
      assert.ok(!/ data-(?:search|facets)=/.test(html), `compilación «${build}», ${path}: las tarjetas ya no llevan data-search ni data-facets`);
      const elements = pageElements(build, path);
      assert.deepEqual(gridProducts(elements), index.products.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(product => product.url), `compilación «${build}», ${path}: las tarjetas son el tramo del índice`);
      const templates = elements.filter(element => element.name === 'template' && element.attributes.has('data-catalog-templates'));
      assert.deepEqual(templates.map(element => element.attributes.get('data-catalog-index')), ['/catalogo/indice.json'], `compilación «${build}», ${path}: una plantilla con la dirección del índice`);
      const area = elements.filter(element => element.attributes.has('data-catalog-results'));
      assert.equal(area.length, 1, `compilación «${build}», ${path}: el área de los resultados`);
      // Desde la página 2: el título y la entrada de la página 1 para el modo resultados y «Página n de m» marcada en la ruta.
      assert.equal(area[0].attributes.get('data-title-first'), page === 1 ? undefined : titleOf(firstTitle), `compilación «${build}», ${path}: data-title-first`);
      const leadOf = root => textOf(allElements(root).find(element => element.name === 'p' && hasClass(element, 't-lead')));
      assert.equal(area[0].attributes.get('data-lead-first'), page === 1 ? undefined : leadOf(firstTitle), `compilación «${build}», ${path}: data-lead-first`);
      const crumbs = elements.filter(element => element.attributes.has('data-catalog-page-crumb')).map(textOf);
      assert.deepEqual(crumbs, page === 1 ? [] : [`Página ${page} de ${count}`], `compilación «${build}», ${path}: el elemento de la ruta que esconde el modo resultados`);
      if (page > 1) assert.equal(titleOf(parseHtml(html).root), `Catálogo, página ${page} de ${count} · Sercom Active`, `compilación «${build}», ${path}: el título`);
    }
  }
});

test('la copia del proyecto, con sus dos listados de dos páginas, pasa las comprobaciones de marcado en producción y en vista previa', async () => {
  for (const [build, preview] of [['norms', false], ['importedPreview', true]]) {
    const { problems, pages } = await checkMarkup(builds[build].directory, { preview });
    assert.equal(pages, [...builds[build].files.keys()].filter(path => path.endsWith('.html')).length, `compilación «${build}»: revisa cada página de la salida`);
    assert.deepEqual(problems.map(problem => `${problem.id} · ${problem.file}: ${problem.message}`), [], `compilación «${build}»`);
  }
});

test('el validador que corre antes de cada compilación de la copia cuenta las fichas importadas', () => {
  // Seis escritas a mano (cinco aprobadas, una de ellas desde el folleto sintético y otra con la foto de una tienda, y un
  // retirado que fue público) y las 54 importadas, aprobadas: cinco en el archivo de la primera marca y 49 en el de la
  // segunda.
  const line = 'Catálogo: 60 productos (6 escritos a mano y 54 importados de 2 archivos) / 59 aprobados / 1 retirados con página informativa.';
  for (const build of ['norms', 'importedPreview']) assert.ok(builds[build].output.includes(line), `compilación «${build}»: el validador no imprimió «${line}»:\n${builds[build].output}`);
});

test('una subcarpeta en importado/ detiene la compilación de la copia en el validador, con su frase, antes de compilar', async () => {
  const folder = join(site, IMPORTED_DIRECTORY, 'subcarpeta');
  const outDir = join(temporary, 'subcarpeta');
  await mkdir(folder);
  await writeFile(join(folder, `${BRAND.id}.json`), JSON.stringify(IMPORTED_DATA));
  try {
    const result = await buildProject(site, 'build', outDir);
    assert.notEqual(result.code, 0, 'la compilación debe detenerse');
    assert.ok(result.output.includes('importado/subcarpeta: es una carpeta; los archivos importados van directamente en importado/ (la compilación no lee las subcarpetas).'), result.output);
    await assert.rejects(readdir(outDir), { code: 'ENOENT' }, 'la compilación se detuvo antes de escribir la salida');
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('el original de una foto no se publica: ningún archivo de la salida tiene los bytes de una de las fotos de la sonda', async () => {
  // La compilación copia a _astro/ cada imagen importada y borra la copia después de convertirla, salvo que una página
  // nombre el original (por ejemplo, leyendo su `src`). La sonda dibuja sus cuatro fotos solo convertidas: la salida no
  // lleva ninguna con sus bytes ni con su formato. (Las fotos de src/assets/productos/ que la sonda no dibuja sí quedan
  // copiadas en la salida de la sonda: es lo que revisan el validador y R-FOTO-02 del escáner en el sitio real.)
  const { createHash } = await import('node:crypto');
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  const originals = new Map();
  for (const name of ['foto-sintetica.png', 'foto-sintetica-700.png', 'foto-sintetica-400.png', 'foto-sintetica-999.png']) originals.set(digest(await readFile(join(PROBE, 'src', name))), name);
  const { directory, files } = builds.production;
  let photos = 0;
  for (const path of files.keys()) {
    const bytes = await readFile(join(directory, ...path.split('/')));
    assert.ok(!originals.has(digest(bytes)), `${path} es el original ${originals.get(digest(bytes))}`);
    if (/^_astro\/foto-sintetica/.test(path)) {
      photos++;
      assert.match(path, /\.webp$/, path);
    }
  }
  assert.equal(photos, 11, 'la sonda publica tres archivos de la foto de 1200 px, tres de la de 700, dos de la de 400 y tres de la de 999');
});

test('la tarjeta de una fila de cuatro y la de una lista con barra lateral de la misma foto solo cambian en `sizes`', () => {
  const { files } = builds.production;
  const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
  const withoutSizes = markup => markup.replace(/\ssizes="[^"]*"/, '');
  // El componente de la foto: la de 1200 × 900 en los dos lugares de tarjeta. La de la fila declara desde 1100 px su
  // caja de cuatro tarjetas sobre las 12 columnas (25vw − 74.25 × 18.75vw − 63.69, y desde 1360, 25vw − 89.25 ×
  // 18.75vw − 74.94; por 4/3) y desde 1457 la de 275 × 198.25 (198.25 × 4/3 = 264.33).
  const photo = files.get('foto/index.html');
  const block = id => photo.match(new RegExp(`<div id="${id}">([\\s\\S]*?)</div>`))[1].trim();
  assert.equal(attribute(block('tarjeta-fila'), 'sizes'), '(max-width: 426px) calc(50vw - 44px), (max-width: 437px) 169.3px, (max-width: 699px) calc(50vw - 49.4px), (max-width: 1099px) calc(50vw - 85.2px), (max-width: 1359px) calc(25vw - 85px), (max-width: 1456px) calc(25vw - 100px), 264.3px');
  assert.notEqual(attribute(block('tarjeta-fila'), 'sizes'), attribute(block('tarjeta'), 'sizes'));
  assert.equal(withoutSizes(block('tarjeta-fila')), withoutSizes(block('tarjeta')));
  // La tarjeta entera (ProductCard) de un producto del catálogo con foto, sin y con `row`: el mismo <article> salvo `sizes`.
  const cards = files.get('tarjetas/index.html');
  const card = id => cards.match(new RegExp(`<div id="${id}">\\s*(<article\\b[\\s\\S]*?</article>)`))?.[1];
  assert.ok(card('lista') && card('fila'), 'la sonda debe dibujar la tarjeta de un producto del catálogo con foto en los dos lugares');
  assert.match(card('lista'), /<img\b[^>]*\ssizes="/);
  assert.notEqual(attribute(card('fila'), 'sizes'), attribute(card('lista'), 'sizes'));
  assert.equal(withoutSizes(card('fila')), withoutSizes(card('lista')));
});

// La foto de una tarjeta declara en `sizes` la caja de su lugar. Lo que las distingue es la caja con la lámina ya en su
// ancho completo (el último valor): 273.33 × 197 en una lista con barra lateral (tres por fila) y 275 × 198.25 en una
// fila de cuatro. Los números salen de las cajas medidas, no de la función que escribe `sizes`; el margen de 0.5 px
// cubre el redondeo del alto del archivo y es menor que la diferencia entre las dos cajas (1.25 px o más).
const cardPhotos = html => [...html.matchAll(/<article class="product\b[^"]*">[\s\S]*?<\/article>/g)]
  .flatMap(([card]) => [...card.matchAll(/<img\b[^>]*\bsizes="[^"]+"[^>]*>/g)].map(match => match[0]));
function assertCardBox(img, boxWidth, boxHeight) {
  const value = name => img.match(new RegExp(`\\s${name}="([^"]*)"`))[1];
  const ratio = Number(value('width')) / Number(value('height'));
  const last = Number(value('sizes').match(/ ([\d.]+)px$/)[1]);
  // Una foto muy angosta ocupa tan poco que las dos cajas no se distinguen: no prueba nada.
  if (ratio < 0.4) return;
  assert.ok(Math.abs(last - Math.min(boxWidth, boxHeight * ratio)) < 0.5, value('sizes'));
}
const moreSection = page => page.match(/<section class="section" aria-labelledby="mas-title">([\s\S]*?)<\/section>/)?.[1] ?? '';

test('la tarjeta de la fila de la portada y la de «Más productos…» declaran la caja de una fila de cuatro, y la de un listado la suya', () => {
  const { files } = builds.real;
  const row = cardPhotos(files.get('index.html'));
  const more = [...files].filter(([path]) => path.startsWith('productos/')).flatMap(([, page]) => cardPhotos(moreSection(page)));
  const listing = [...files].filter(([path]) => /^categorias\/[^/]+\/index\.html$/.test(path)).flatMap(([, page]) => cardPhotos(page));
  assert.ok(row.length > 0 && more.length > 0 && listing.length > 0, `${row.length} · ${more.length} · ${listing.length}`);
  for (const img of [...row, ...more]) assertCardBox(img, 275, 198.25);
  for (const img of listing) assertCardBox(img, 820 / 3, 197);
});
