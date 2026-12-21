import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { importBrand, unusedPhotos } from '../scripts/importar/orden.mjs';
import { validateProject, DATA_FILES } from '../scripts/validate-catalog.mjs';
import { emptiedCatalog, makeTree, readJson, readText, removeTree } from './helpers.mjs';

// La orden del importador (scripts/importar/orden.mjs) sobre una copia temporal de los datos del proyecto, con el
// catálogo escrito a mano vaciado y una descarga sintética con sus fotos hechas en la prueba.
const catalog = await readJson('src/data/catalog.json');
const [registryText, brandsText, examplesText] = await Promise.all([DATA_FILES.registry, DATA_FILES.brands, DATA_FILES.examples].map(readText));
const SITE = 'https://www.goldeneagle.com.mx';
const FILE = 'src/data/importado/golden-eagle.json';
const REPORT = 'src/data/importado/golden-eagle.informe.md';
const MANIFEST = 'src/data/importado/golden-eagle.manifiesto.json';
const PHOTOS = 'src/assets/productos';

const row = n => ({
  url: `${SITE}/producto-sintetico/?p=${n}`, fetchedAt: '2026-11-20T10:00:00Z', status: 200, title: `Guante sintético ${n}`,
  codes: [{ label: 'Código', value: `SIN-${n}` }], categories: ['Guantes sintéticos'], summary: `Frase sintética del guante ${n} para ensayos.`,
  features: ['Línea sintética A', 'Línea sintética B'], specs: [{ name: 'Material', value: 'Fibra sintética' }],
  images: [{ role: 'main', url: `${SITE}/fotos/sin-${n}.jpg`, file: `imagenes/sin-${n}.jpg` }],
});
const settings = { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } } };
const module = (extra = {}) => ({ settings: { ...settings, ...extra } });

/** Un proyecto temporal y una descarga de `count` productos. */
async function project(count = 5) {
  const handWritten = emptiedCatalog(catalog);
  for (const category of handWritten.categories) category.status = 'approved';
  const root = await makeTree({
    [DATA_FILES.catalog]: JSON.stringify(handWritten), [DATA_FILES.registry]: registryText, [DATA_FILES.brands]: brandsText, [DATA_FILES.examples]: examplesText,
  });
  const folder = join(root, 'descarga');
  await mkdir(join(folder, 'imagenes'), { recursive: true });
  const rows = Array.from({ length: count }, (_, i) => row(i + 1));
  for (const [i] of rows.entries()) {
    const photo = await sharp({ create: { width: 500 + i, height: 420, channels: 3, background: { r: 40 * i, g: 120, b: 200 } } }).jpeg().toBuffer();
    await writeFile(join(folder, 'imagenes', `sin-${i + 1}.jpg`), photo);
  }
  await writeRows(folder, rows);
  return { root, folder, rows };
}
const writeRows = (folder, rows) => writeFile(join(folder, 'productos.jsonl'), rows.map(item => JSON.stringify(item)).join('\n'));
const run = (root, folder, extra = {}) => importBrand({ root, brandId: 'golden-eagle', folder, module: module(), ...extra });
/** Lo que hay en los archivos que escribe la orden: el archivo, su manifiesto, el informe y cada foto. */
async function snapshot(root) {
  const out = {};
  for (const path of [FILE, MANIFEST, REPORT]) out[path] = existsSync(join(root, path)) ? await readFile(join(root, path), 'utf8') : null;
  if (existsSync(join(root, PHOTOS))) for (const name of (await readdir(join(root, PHOTOS))).sort()) out[`${PHOTOS}/${name}`] = (await readFile(join(root, PHOTOS, name))).toString('base64');
  return out;
}

test('una primera importación escribe el archivo, las fotos y el informe, y el proyecto pasa el validador', async () => {
  const { root, folder } = await project();
  try {
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    // Primero el manifiesto y el archivo de la marca, luego el informe y al final las fotos.
    assert.deepEqual(result.written, [MANIFEST, FILE, REPORT, ...[1, 2, 3, 4, 5].map(n => `${PHOTOS}/golden-eagle-sin-${n}.webp`)]);
    const data = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    assert.deepEqual(Object.keys(data), ['schemaVersion', 'brandId', 'products']);
    assert.deepEqual(data.products.map(product => product.id), [1, 2, 3, 4, 5].map(n => `golden-eagle-sin-${n}`));
    assert.deepEqual(data.products[0].image, { file: 'golden-eagle-sin-1.webp', alt: 'Guante sintético 1 SIN-1', sourceUrl: `${SITE}/producto-sintetico/?p=1`, usageConfirmed: true });
    assert.ok((await readFile(join(root, FILE), 'utf8')).endsWith('}\n'));
    const report = await readFile(join(root, REPORT), 'utf8');
    assert.match(report, /^# Importación de Golden Eagle \(golden-eagle\)/);
    assert.match(report, /- Fichas escritas: 5 /);
    assert.deepEqual(result.lines.at(-1), 'Para revisar el resultado: npm run check');
    const validation = await validateProject(root);
    assert.deepEqual(validation.errors, []);
  } finally {
    await removeTree(root);
  }
});

test('una segunda corrida sobre la misma carpeta no cambia ningún byte, aunque las filas vengan en otro orden', async () => {
  const { root, folder, rows } = await project();
  try {
    await run(root, folder);
    const before = await snapshot(root);
    const again = await run(root, folder);
    assert.deepEqual(again.written, []);
    await writeRows(folder, [rows[3], rows[0], rows[4], rows[2], rows[1]]);
    const shuffled = await run(root, folder);
    assert.deepEqual(shuffled.written, []);
    assert.deepEqual(await snapshot(root), before);
  } finally {
    await removeTree(root);
  }
});

test('un producto que ya no aparece en lo bajado se conserva con su foto', async () => {
  const { root, folder, rows } = await project();
  try {
    await run(root, folder);
    await writeRows(folder, rows.slice(1));
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const data = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    assert.deepEqual(data.products.map(product => product.id), [1, 2, 3, 4, 5].map(n => `golden-eagle-sin-${n}`));
    assert.ok(existsSync(join(root, PHOTOS, 'golden-eagle-sin-1.webp')));
    const report = await readFile(join(root, REPORT), 'utf8');
    assert.match(report, /## Conservadas de antes\n\n.*\n\n- Guante sintético 1 SIN-1 \(golden-eagle-sin-1, .*\) — ya no aparece en lo bajado\n/);
    assert.match(report, /\(conservadas de antes: 1; /);
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('una importación con menos del 80 % de las fichas de antes se detiene, salvo con --aceptar-baja', async () => {
  const { root, folder, rows } = await project();
  try {
    await run(root, folder);
    const before = await snapshot(root);
    // Dos productos ya no están en lo bajado: 3 de 5.
    await writeRows(folder, rows.slice(2));
    const stopped = await run(root, folder);
    assert.equal(stopped.ok, false);
    assert.deepEqual(stopped.lines, [
      'La importación de Golden Eagle se detiene y no escribe nada:',
      '- La descarga parece incompleta: esta vez salen 3 fichas de lo bajado y el archivo de golden-eagle tiene 5. Revisa la descarga. --aceptar-baja solo deja seguir la importación: las fichas que no salen se conservan como estaban, no se retiran ni se borran; para retirar un producto, agrégalo a retired en la configuración de la marca.',
    ]);
    assert.deepEqual(await snapshot(root), before);
    // Con 4 de 5 sí escribe.
    await writeRows(folder, rows.slice(1));
    assert.equal((await run(root, folder)).ok, true);
    // Con --aceptar-baja, y la página del 3 que la configuración dice que no es un producto: salen 2.
    await writeRows(folder, rows.slice(2));
    const accepted = await run(root, folder, { acceptDrop: true, module: module({ skip: [{ model: 'SIN-3', reason: 'Página sintética que no es un producto.' }] }) });
    assert.equal(accepted.ok, true, accepted.lines.join('\n'));
    const ids = JSON.parse(await readFile(join(root, FILE), 'utf8')).products.map(product => product.id);
    // Lo que ya no está en lo bajado se conserva; lo que la configuración dice que no es un producto, no.
    assert.deepEqual(ids, ['golden-eagle-sin-1', 'golden-eagle-sin-2', 'golden-eagle-sin-4', 'golden-eagle-sin-5']);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-3.webp')), false);
  } finally {
    await removeTree(root);
  }
});

test('con --simular hace todo y no escribe nada', async () => {
  const { root, folder } = await project();
  try {
    const result = await run(root, folder, { simulate: true });
    assert.equal(result.ok, true);
    assert.deepEqual(result.written, []);
    assert.equal(result.records.length, 5);
    assert.ok(result.lines.includes('Simulación: no se escribió nada. Para escribirlo, corre la orden sin --simular.'));
    assert.deepEqual(await snapshot(root), { [FILE]: null, [MANIFEST]: null, [REPORT]: null });
  } finally {
    await removeTree(root);
  }
});

test('una falla a la mitad de la escritura deja los archivos de antes como estaban', async () => {
  const { root, folder, rows } = await project();
  try {
    await run(root, folder);
    const before = await snapshot(root);
    // Otra descarga: un texto distinto, una foto distinta y un producto sin foto.
    const photo = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#aa3300' } }).jpeg().toBuffer();
    await writeFile(join(folder, 'imagenes', 'sin-2.jpg'), photo);
    await writeRows(folder, [{ ...rows[0], summary: 'Otra frase sintética para ensayos.' }, rows[1], rows[2], { ...rows[3], images: [] }, rows[4]]);
    const touched = [];
    await assert.rejects(run(root, folder, { beforeWrite: path => { touched.push(path); if (path === REPORT) throw new Error('falla sintética al escribir'); } }), /falla sintética/);
    // El manifiesto se escribe dos veces: con las fichas de antes y las de ahora, y después solo con las de ahora.
    assert.deepEqual(touched, [MANIFEST, FILE, MANIFEST, REPORT]);
    assert.deepEqual(await snapshot(root), before);
    // Sin la falla, cambia lo que cambió y se quita la foto que ya no se usa.
    const result = await run(root, folder);
    assert.deepEqual(result.written, [MANIFEST, FILE, REPORT, `${PHOTOS}/golden-eagle-sin-2.webp`, `${PHOTOS}/golden-eagle-sin-4.webp`]);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-4.webp')), false);
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('un producto retirado en la configuración se escribe retirado y su foto se quita', async () => {
  const { root, folder } = await project();
  try {
    await run(root, folder);
    const result = await run(root, folder, { module: module({ retired: [{ model: 'SIN-2', reason: 'El negocio dejó de ofrecerlo.' }] }) });
    assert.equal(result.ok, true, result.lines.join('\n'));
    const record = JSON.parse(await readFile(join(root, FILE), 'utf8')).products.find(product => product.id === 'golden-eagle-sin-2');
    assert.equal(record.status, 'retired');
    assert.equal(record.image, undefined);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')), false);
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('lo que detiene la orden antes de transformar dice qué hacer, y no escribe nada', async () => {
  const { root, folder, rows } = await project(2);
  try {
    const stop = async options => {
      const result = await importBrand({ root, brandId: 'golden-eagle', folder, ...options });
      assert.equal(result.ok, false);
      assert.deepEqual(await snapshot(root), { [FILE]: null, [MANIFEST]: null, [REPORT]: null });
      return result.lines.slice(1).join('\n');
    };
    const empty = join(root, 'sin-modulos');
    await mkdir(empty);
    assert.equal(await stop({ modulesDirectory: empty }), '- Golden Eagle no tiene módulo: escribe scripts/importar/marcas/golden-eagle.mjs con su configuración (docs/importar-un-catalogo.md dice cómo).');
    assert.equal(await stop({ brandId: 'marca-sintetica', module: module() }), '- «marca-sintetica» no es una marca de src/data/brands.json; usa el id de una marca, como golden-eagle.');
    assert.match(await stop({ module: module({ modeloLabels: ['Código'] }) }), /^- El módulo de golden-eagle: settings\.modeloLabels: clave desconocida/);
    assert.equal(await stop({ module: module(), folder: join(root, 'otra') }), `- ${join(root, 'otra')} no tiene productos.jsonl: pasa la carpeta de la descarga de la marca, la que tiene productos.jsonl e imagenes/.`);
    await writeFile(join(folder, 'productos.jsonl'), `${JSON.stringify(rows[0])}\n{ no es JSON\n`);
    assert.match(await stop({ module: module() }), /^- La línea 2 de productos\.jsonl no es JSON/);
    // La revisión de lo bajado: las variantes de otro producto.
    const variants = [{ label: 'Chica', code: 'SIN-X-CH' }, { label: 'Grande', code: 'SIN-X-GR' }];
    await writeRows(folder, rows.map(item => ({ ...item, variants })));
    const audit = await stop({ module: module() });
    assert.match(audit, /^- El mismo juego de códigos de variante en dos productos o más: 2 de 2\./);
    assert.ok(audit.endsWith('Los datos bajados de esta marca parecen estar mal leídos; hay que corregir la descarga, no el importador.'));
  } finally {
    await removeTree(root);
  }
});

test('la prueba de origen detiene la orden con un lector que escribe una palabra', async () => {
  const { root, folder } = await project(2);
  try {
    const reader = item => ({ ...item, features: [...item.features, 'Línea que la página no tiene'] });
    const result = await importBrand({ root, brandId: 'golden-eagle', folder, module: { ...module(), reader } });
    assert.equal(result.ok, false);
    assert.match(result.lines[1], /^- La prueba de origen no encuentra en la página bajada la característica 3 de golden-eagle-sin-1 /);
    assert.deepEqual(await snapshot(root), { [FILE]: null, [MANIFEST]: null, [REPORT]: null });
  } finally {
    await removeTree(root);
  }
});

test('una foto de la marca que ya no usa nadie se quita; las de otras marcas y otros archivos no se tocan', async () => {
  const { root, folder, rows } = await project(2);
  try {
    await run(root, folder);
    const other = join(root, PHOTOS, 'otra-marca-sintetica.webp');
    await writeFile(other, 'no es de esta marca');
    await rm(join(folder, 'imagenes', 'sin-1.jpg'));
    const result = await run(root, folder);
    assert.equal(result.ok, true);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-1.webp')), false);
    assert.equal(existsSync(other), true);
    assert.match(await readFile(join(root, REPORT), 'utf8'), /- foto · el archivo de la foto no está en la carpeta: 1/);
    assert.equal(JSON.parse(await readFile(join(root, FILE), 'utf8')).products[0].image, undefined);
    assert.equal(rows.length, 2);
  } finally {
    await removeTree(root);
  }
});

test('una corrida completa quita toda foto de la marca que no usa ninguna ficha, también la que dejó una corrida cortada, y las nombra', async () => {
  const { root, folder } = await project(2);
  try {
    // Una ficha escrita a mano de la marca, con su foto: su foto empieza igual y no se toca.
    const handWritten = catalog.products.find(product => product.brandId === 'golden-eagle' && product.image?.file);
    const written = JSON.parse(await readFile(join(root, DATA_FILES.catalog), 'utf8'));
    for (const category of written.categories) if (handWritten.categoryIds.includes(category.id)) category.status = 'approved';
    await writeFile(join(root, DATA_FILES.catalog), JSON.stringify({ ...written, products: [handWritten] }));
    await mkdir(join(root, PHOTOS), { recursive: true });
    await writeFile(join(root, PHOTOS, handWritten.image.file), await readFile(join(PHOTOS, handWritten.image.file)));
    const first = await run(root, folder);
    assert.equal(first.ok, true, first.lines.join('\n'));
    // Lo que deja una corrida que se cortó antes de quitar una foto que ya no se usa: una foto de la marca sin ficha.
    const orphan = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#808080' } }).webp().toBuffer();
    await writeFile(join(root, PHOTOS, 'golden-eagle-sin-77.webp'), orphan);
    const other = join(root, PHOTOS, 'otra-marca-sintetica-1.webp');
    await writeFile(other, orphan);
    assert.ok((await validateProject(root)).errors.some(error => error.includes('golden-eagle-sin-77.webp')));
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-77.webp')), false);
    assert.ok(result.lines.includes('Fotos de la marca que no usa ninguna ficha, quitadas: golden-eagle-sin-77.webp.'), result.lines.join('\n'));
    assert.deepEqual(result.written, [`${PHOTOS}/golden-eagle-sin-77.webp`]);
    // La foto de la ficha escrita a mano y la de otra marca siguen.
    assert.equal(existsSync(join(root, PHOTOS, handWritten.image.file)), true);
    assert.equal(existsSync(other), true);
    // Una simulación solo dice cuáles quitaría.
    await writeFile(join(root, PHOTOS, 'golden-eagle-sin-78.webp'), orphan);
    const simulated = await run(root, folder, { simulate: true });
    assert.ok(simulated.lines.includes('Fotos de la marca que no usa ninguna ficha, que se quitarían: golden-eagle-sin-78.webp.'), simulated.lines.join('\n'));
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-78.webp')), true);
  } finally {
    await removeTree(root);
  }
});

test('las fotos de la marca que no usa ninguna ficha no incluyen las de una marca cuyo id empieza igual ni los «.importando»', async () => {
  const root = await makeTree({
    [`${PHOTOS}/golden-eagle-sin-1.webp`]: 'usada', [`${PHOTOS}/golden-eagle-sin-2.webp`]: 'sin ficha',
    [`${PHOTOS}/golden-eagle-pro-sin-3.webp`]: 'de otra marca', [`${PHOTOS}/golden-eagle-sin-4.webp.importando`]: 'a medias',
    [`${PHOTOS}/otra-marca-sin-5.webp`]: 'de otra marca',
  });
  try {
    const brands = [{ id: 'golden-eagle' }, { id: 'golden-eagle-pro' }, { id: 'otra-marca' }];
    assert.deepEqual(await unusedPhotos(root, 'golden-eagle', brands, [[{ image: { file: 'golden-eagle-sin-1.webp' } }]]), ['golden-eagle-sin-2.webp']);
    // Una simulación no quita los restos de una corrida cortada: tampoco los nombra como fotos sin ficha.
    const simulated = await unusedPhotos(root, 'golden-eagle', brands, [[]]);
    assert.deepEqual(simulated, ['golden-eagle-sin-1.webp', 'golden-eagle-sin-2.webp']);
  } finally {
    await removeTree(root);
  }
});

test('la orden escribe junto al archivo de la marca un manifiesto con cada ficha que escribió, su página y su huella', async () => {
  const { root, folder } = await project(2);
  try {
    await run(root, folder);
    const manifest = JSON.parse(await readFile(join(root, MANIFEST), 'utf8'));
    assert.deepEqual(Object.keys(manifest), ['schemaVersion', 'brandId', 'records']);
    assert.equal(manifest.brandId, 'golden-eagle');
    assert.deepEqual(manifest.records.map(entry => [entry.id, entry.page]), [
      ['golden-eagle-sin-1', `${SITE}/producto-sintetico/?p=1`], ['golden-eagle-sin-2', `${SITE}/producto-sintetico/?p=2`],
    ]);
    for (const entry of manifest.records) assert.match(entry.sha256, /^[0-9a-f]{64}$/);
    // El sitio no lee el manifiesto: el proyecto sigue pasando el validador.
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('una ficha agregada o cambiada a mano en el archivo de la marca detiene la orden; quitar la edición la deja seguir', async () => {
  const { root, folder } = await project(3);
  try {
    await run(root, folder);
    const clean = await readFile(join(root, FILE), 'utf8');
    const data = JSON.parse(clean);
    const way = `Para seguir, quita esa edición o esa ficha de ${FILE} (o borra ${FILE} y ${MANIFEST}) y vuelve a correr la orden: una ficha importada no se corrige a mano, se corrige en el módulo de la marca (docs/importar-un-catalogo.md).`;

    // Una ficha agregada a mano.
    const added = { ...data.products[0], id: 'golden-eagle-agregada-a-mano', model: 'MANO-1', name: 'Guante agregado a mano' };
    await writeFile(join(root, FILE), JSON.stringify({ ...data, products: [...data.products, added] }, null, 2));
    const edited = await snapshot(root);
    const stopped = await run(root, folder);
    assert.equal(stopped.ok, false);
    assert.deepEqual(stopped.lines.slice(1), [
      `- El archivo se editó a mano: la ficha golden-eagle-agregada-a-mano de ${FILE} no la escribió el importador (no está en ${MANIFEST}).`,
      `- ${way}`,
    ]);
    assert.deepEqual(await snapshot(root), edited);

    // Una ficha cambiada a mano.
    const changed = data.products.map((record, index) => (index === 1 ? { ...record, summary: 'Frase cambiada a mano para ensayos.' } : record));
    await writeFile(join(root, FILE), JSON.stringify({ ...data, products: changed }, null, 2));
    const again = await run(root, folder);
    assert.equal(again.ok, false);
    assert.deepEqual(again.lines.slice(1), [`- El archivo se editó a mano: la ficha golden-eagle-sin-2 de ${FILE} cambió desde que el importador la escribió.`, `- ${way}`]);

    // Sin la edición, la orden sigue y escribe lo mismo que antes.
    await writeFile(join(root, FILE), clean);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.deepEqual(result.written, []);
  } finally {
    await removeTree(root);
  }
});

test('un archivo de la marca sin manifiesto, o con uno que no se puede leer, detiene la orden con una sola línea que dice cómo escribirlo de nuevo', async () => {
  const { root, folder } = await project(3);
  try {
    await run(root, folder);
    const clean = await readFile(join(root, FILE), 'utf8');
    const tail = `sin él no se puede saber si el importador escribió así las fichas del archivo. Para escribirlo de nuevo, borra ${FILE}`;
    const rerun = 'y vuelve a correr el importador con la carpeta de lo bajado de la marca (node scripts/importar-catalogo.mjs golden-eagle <carpeta>): escribe los dos.';
    // Sin manifiesto.
    await rm(join(root, MANIFEST));
    const before = await snapshot(root);
    const missing = await run(root, folder);
    assert.equal(missing.ok, false);
    assert.deepEqual(missing.lines.slice(1), [`- Falta el manifiesto ${MANIFEST} del archivo ${FILE}: ${tail} ${rerun}`]);
    assert.deepEqual(await snapshot(root), before);
    // Con uno que no es JSON.
    await writeFile(join(root, MANIFEST), 'no es JSON');
    const broken = await run(root, folder);
    assert.equal(broken.ok, false);
    assert.deepEqual(broken.lines.slice(1), [`- El manifiesto ${MANIFEST} del archivo ${FILE} no es JSON válido: ${tail} y ${MANIFEST} ${rerun}`]);
    // Lo que dice la línea: borrar el archivo (y el manifiesto roto) y volver a correr la orden escribe los dos.
    await rm(join(root, FILE));
    await rm(join(root, MANIFEST));
    assert.equal((await run(root, folder)).ok, true);
    assert.equal(await readFile(join(root, FILE), 'utf8'), clean);
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('una página que esta vez da otro código reemplaza su ficha de antes, y el informe dice cuál', async () => {
  const { root, folder, rows } = await project(3);
  try {
    await run(root, folder);
    await writeRows(folder, [rows[0], rows[1], { ...rows[2], codes: [{ label: 'Código', value: 'SIN-30' }] }]);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const ids = JSON.parse(await readFile(join(root, FILE), 'utf8')).products.map(product => product.id);
    assert.deepEqual(ids, ['golden-eagle-sin-1', 'golden-eagle-sin-2', 'golden-eagle-sin-30']);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-3.webp')), false);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-30.webp')), true);
    const report = await readFile(join(root, REPORT), 'utf8');
    assert.match(report, /\(conservadas de antes: 0; reemplazadas: 1; retiradas: 0\)/);
    assert.ok(result.lines.includes('Fichas escritas: 3 (con foto: 3; conservadas de antes: 0; reemplazadas: 1; retiradas: 0).'));
    assert.ok(report.includes(`## Reemplazadas (su página dio esta vez otra ficha)\n\nUna página da un solo producto: la ficha de antes se quita y queda la de esta vez.\n\n- golden-eagle-sin-3 → golden-eagle-sin-30 (${SITE}/producto-sintetico/?p=3)`));
    assert.doesNotMatch(report, /## Conservadas de antes/);
    const manifest = JSON.parse(await readFile(join(root, MANIFEST), 'utf8'));
    assert.deepEqual(manifest.records.map(entry => entry.id), ids);
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('una ficha nueva con el id de una ficha de antes que viene de otra página detiene la orden y nombra las dos páginas', async () => {
  const { root, folder, rows } = await project(6);
  try {
    await run(root, folder);
    const before = await snapshot(root);
    // La página 3 ya no está en lo bajado (su ficha se conservaría), y la página 2 da esta vez el código de la 3.
    await writeRows(folder, [rows[0], { ...rows[1], codes: [{ label: 'Código', value: 'SIN-3' }] }, ...rows.slice(3)]);
    const result = await run(root, folder);
    assert.equal(result.ok, false);
    const text = result.lines.join('\n');
    assert.match(text, /golden-eagle-sin-3/);
    assert.ok(text.includes(`${SITE}/producto-sintetico/?p=3`) && text.includes(`${SITE}/producto-sintetico/?p=2`), text);
    assert.deepEqual(await snapshot(root), before);
    // Con las dos páginas en lo bajado (los códigos cambiaron de página), también.
    await writeRows(folder, [rows[0], { ...rows[1], codes: [{ label: 'Código', value: 'SIN-3' }] }, { ...rows[2], codes: [{ label: 'Código', value: 'SIN-2' }] }, ...rows.slice(3)]);
    const swapped = await run(root, folder);
    assert.equal(swapped.ok, false);
    assert.deepEqual(await snapshot(root), before);
    // Quitar la ficha de antes del archivo de la marca la deja seguir: la página 2 da golden-eagle-sin-3.
    await writeRows(folder, [rows[0], { ...rows[1], codes: [{ label: 'Código', value: 'SIN-3' }] }, ...rows.slice(3)]);
    const file = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    await writeFile(join(root, FILE), `${JSON.stringify({ ...file, products: file.products.filter(product => product.id !== 'golden-eagle-sin-3') }, null, 2)}\n`);
    const after = await run(root, folder);
    assert.equal(after.ok, true, after.lines.join('\n'));
    const written = JSON.parse(await readFile(join(root, FILE), 'utf8')).products;
    assert.equal(written.find(product => product.id === 'golden-eagle-sin-3').source.url, `${SITE}/producto-sintetico/?p=2`);
  } finally {
    await removeTree(root);
  }
});

test('una página que no respondió 200 se dice una sola vez, con su ficha de antes conservada', async () => {
  // 21 productos: una página de 21 que no responde queda bajo el tope de la revisión de lo bajado.
  const { root, folder, rows } = await project(21);
  try {
    await run(root, folder);
    await writeRows(folder, rows.map((item, index) => (index === 1 ? { ...item, status: 404 } : item)));
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const ids = JSON.parse(await readFile(join(root, FILE), 'utf8')).products.map(product => product.id);
    assert.ok(ids.includes('golden-eagle-sin-2'));
    const report = await readFile(join(root, REPORT), 'utf8');
    assert.match(report, /\(no respondieron 200: 1; /);
    assert.match(report, /\(conservadas de antes: 1; reemplazadas: 0; retiradas: 0\)/);
    assert.ok(report.includes(`## Páginas que no respondieron 200\n\n- Guante sintético 2 — respondió 404 (${SITE}/producto-sintetico/?p=2); se conserva su ficha de antes, golden-eagle-sin-2`));
    assert.doesNotMatch(report, /## Conservadas de antes/);
    assert.equal(report.match(/golden-eagle-sin-2(?!\d)/g).length, 1);
  } finally {
    await removeTree(root);
  }
});

test('una corrida que se mata a la mitad no deja nada a medias, y la siguiente quita sus restos y termina', async () => {
  const { root, folder, rows } = await project(3);
  const child = join(root, 'matar.mjs');
  try {
    await run(root, folder);
    const before = await snapshot(root);
    // Otra descarga con un producto nuevo; la corrida se mata (SIGKILL) justo antes de escribir el primer archivo.
    await writeRows(folder, [...rows, { ...rows[0], url: `${SITE}/producto-sintetico/?p=9`, title: 'Guante sintético 9', codes: [{ label: 'Código', value: 'SIN-9' }], images: [] }]);
    const order = new URL('../scripts/importar/orden.mjs', import.meta.url).href;
    // El proceso hijo corre la orden y se mata (SIGKILL) antes de escribir el primer archivo cuyo nombre termina así.
    await writeFile(child, `import { importBrand } from ${JSON.stringify(order)};
const end = process.argv[2];
await importBrand({ root: ${JSON.stringify(root)}, brandId: 'golden-eagle', folder: ${JSON.stringify(folder)}, module: { settings: ${JSON.stringify(settings)} },
  beforeWrite: path => { if (path.endsWith(end)) process.kill(process.pid, 'SIGKILL'); } });
`);
    const { spawnSync } = await import('node:child_process');
    const kill = end => spawnSync(process.execPath, [child, end], { encoding: 'utf8' });
    const killed = kill('.json');
    assert.equal(killed.signal, 'SIGKILL', killed.stderr);
    assert.deepEqual(await snapshot(root), before);
    assert.deepEqual((await validateProject(root)).errors, []);
    // Un «.importando» que dejó otra corrida cortada entre escribir una foto y ponerla en su lugar.
    await writeFile(join(root, PHOTOS, 'golden-eagle-sin-9.webp.importando'), 'resto sintético');
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.match(result.lines[0], /^Se quitaron los restos de una importación que se cortó: src\/assets\/productos\/golden-eagle-sin-9\.webp\.importando, .*importar-golden-eagle-[0-9a-f]{12}-/);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-9.webp.importando')), false);
    assert.equal(JSON.parse(await readFile(join(root, FILE), 'utf8')).products.length, 4);
    assert.deepEqual((await validateProject(root)).errors, []);
    // La siguiente ya no encuentra restos.
    assert.doesNotMatch((await run(root, folder)).lines.join('\n'), /restos/);

    // Muerta al escribir las fotos, que van al final: el archivo de la marca ya es el nuevo y está de acuerdo con su
    // manifiesto, así que la siguiente corrida no lo toma por editado a mano, quita la carpeta temporal y escribe lo que faltó.
    await writeRows(folder, [...rows, { ...rows[0], url: `${SITE}/producto-sintetico/?p=8`, title: 'Guante sintético 8', codes: [{ label: 'Código', value: 'SIN-8' }] }]);
    assert.equal(kill('.webp').signal, 'SIGKILL');
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-8.webp')), false);
    const resumed = await run(root, folder);
    assert.equal(resumed.ok, true, resumed.lines.join('\n'));
    assert.match(resumed.lines[0], /^Se quitaron los restos de una importación que se cortó: .*importar-golden-eagle-[0-9a-f]{12}-/);
    assert.deepEqual(resumed.written, [`${PHOTOS}/golden-eagle-sin-8.webp`]);
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    // Si la prueba falla, la carpeta temporal de una corrida matada puede quedar: se quita aquí.
    const prefix = `importar-golden-eagle-${createHash('sha256').update(resolve(root)).digest('hex').slice(0, 12)}-`;
    for (const name of (await readdir(tmpdir())).filter(item => item.startsWith(prefix))) await rm(join(tmpdir(), name), { recursive: true, force: true });
    await removeTree(root);
  }
});

test('una ficha conservada que ya no pasa el validador detiene la orden: el resultado entero pasa por él', async () => {
  const { root, folder, rows } = await project(5);
  try {
    await run(root, folder);
    const before = await snapshot(root);
    // La categoría de las fichas de antes deja de existir en catalog.json, y lo bajado de esta vez va a otra categoría;
    // el producto 1 ya no está en lo bajado y su ficha se conserva, con la categoría que ya no existe.
    const written = JSON.parse(await readFile(join(root, DATA_FILES.catalog), 'utf8'));
    await writeFile(join(root, DATA_FILES.catalog), JSON.stringify({ ...written, categories: written.categories.filter(category => category.id !== 'manos') }));
    await writeRows(folder, rows.slice(1));
    const result = await run(root, folder, { module: module({ categories: { 'Guantes sintéticos': { categoryIds: ['ropa'] } } }) });
    assert.equal(result.ok, false);
    // products[0] es la ficha conservada, golden-eagle-sin-1: la ficha sola no pasa otra vez por el validador, el resultado sí.
    assert.deepEqual(result.lines.slice(1), [
      '- El resultado no pasa el validador del catálogo; es un defecto del importador o de la configuración de la marca:',
      '- importado/golden-eagle.json: products[0]: faltan categorías válidas.',
      '- importado/golden-eagle.json: products[0]: categoría pendiente de aprobación.',
    ]);
    assert.deepEqual(await snapshot(root), before);
  } finally {
    await removeTree(root);
  }
});

test('una ficha nueva sin foto, sin descripción, sin características y sin especificaciones se retiene: «la página no publica datos del producto»', async () => {
  const { root, folder, rows } = await project(5);
  try {
    // 2: solo su nombre, su código y su categoría. 3: sin texto, pero con foto. 4: sin foto ni texto, con una fila de la
    // tabla. 5: sin texto, con una foto que no se puede convertir (más chica que el mínimo).
    const bare = ({ summary: _summary, features: _features, specs: _specs, images: _images, ...rest }) => rest;
    rows[1] = bare(rows[1]);
    rows[2] = { ...bare(rows[2]), images: rows[2].images };
    rows[3] = { ...bare(rows[3]), specs: [{ name: 'Material', value: 'Fibra sintética' }] };
    rows[4] = { ...bare(rows[4]), images: rows[4].images };
    await writeFile(join(folder, 'imagenes', 'sin-5.jpg'), await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 1, g: 2, b: 3 } } }).jpeg().toBuffer());
    await writeRows(folder, rows);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const data = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    assert.deepEqual(data.products.map(product => product.id), [1, 3, 4].map(n => `golden-eagle-sin-${n}`));
    const held = result.report.held.filter(entry => entry.reason === 'la página no publica datos del producto');
    assert.deepEqual(held.map(entry => entry.url), [rows[1].url, rows[4].url]);
    assert.match(result.lines.join('\n'), /retenidas: 2/);
    const report = await readFile(join(root, REPORT), 'utf8');
    assert.match(report, /la página no publica datos del producto/);
    assert.ok(!existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')) && !existsSync(join(root, PHOTOS, 'golden-eagle-sin-5.webp')));
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('withoutPhoto escribe la ficha sin foto y quita su archivo, sin tocar nada a mano; el proyecto pasa el validador', async () => {
  const { root, folder } = await project(3);
  try {
    assert.equal((await run(root, folder)).ok, true);
    assert.ok(existsSync(join(root, PHOTOS, 'golden-eagle-sin-1.webp')));
    const reason = 'El fabricante pidió quitar la foto sintética.';
    const result = await run(root, folder, { module: module({ withoutPhoto: [{ model: 'SIN-1', reason }, { url: `${SITE}/producto-sintetico/?p=3`, reason }] }) });
    assert.equal(result.ok, true, result.lines.join('\n'));
    const data = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    assert.deepEqual(data.products.map(product => [product.id, Boolean(product.image)]), [['golden-eagle-sin-1', false], ['golden-eagle-sin-2', true], ['golden-eagle-sin-3', false]]);
    assert.ok(!existsSync(join(root, PHOTOS, 'golden-eagle-sin-1.webp')) && !existsSync(join(root, PHOTOS, 'golden-eagle-sin-3.webp')));
    assert.ok(existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')));
    assert.match(await readFile(join(root, REPORT), 'utf8'), /la configuración la deja sin foto \(withoutPhoto\)/);
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('mainPhotos escribe la foto dada desde la carpeta de la descarga; una entrada que no encuentra nada se avisa; el proyecto pasa el validador', async () => {
  const { root, folder } = await project(3);
  try {
    // La foto dada del 1 es una copia de la del 2: su WebP sale con los mismos bytes que el del 2.
    await mkdir(join(folder, 'fotos-agregadas'), { recursive: true });
    await writeFile(join(folder, 'fotos-agregadas', 'sin-1.jpg'), await readFile(join(folder, 'imagenes', 'sin-2.jpg')));
    const reason = 'Su foto principal es chica.';
    const chosen = { model: 'SIN-1', file: 'fotos-agregadas/sin-1.jpg', photoUrl: `${SITE}/fotos/grande/sin-1.jpg`, reason };
    const missing = { model: 'SIN-O9', file: 'fotos-agregadas/sin-1.jpg', photoUrl: `${SITE}/fotos/grande/sin-1.jpg`, reason };
    const result = await run(root, folder, { module: module({ mainPhotos: [chosen, missing] }) });
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.deepEqual(await readFile(join(root, PHOTOS, 'golden-eagle-sin-1.webp')), await readFile(join(root, PHOTOS, 'golden-eagle-sin-2.webp')));
    const data = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    // La ficha cita su página, como las demás: la foto dada es del mismo producto y de su fabricante.
    assert.equal(data.products[0].image.sourceUrl, data.products[0].source.url);
    assert.deepEqual(result.lines.filter(line => line.startsWith('Aviso: ')), ['Aviso: mainPhotos SIN-O9 no nombra ninguna página leída ni ninguna ficha de antes, y no dio ninguna foto; revisa el ajuste en scripts/importar/marcas/golden-eagle.mjs.']);
    const report = await readFile(join(root, REPORT), 'utf8');
    assert.match(report, /- mainPhotos SIN-O9: no nombra ninguna página leída ni ninguna ficha de antes, y no dio ninguna foto: revisar el ajuste/);
    assert.deepEqual((await validateProject(root)).errors, []);
    // Un archivo que no está en la carpeta: la ficha va sin foto y el informe lo dice; nada se detiene.
    const gone = await run(root, folder, { module: module({ mainPhotos: [{ ...chosen, file: 'fotos-agregadas/no-esta.jpg' }] }) });
    assert.equal(gone.ok, true, gone.lines.join('\n'));
    assert.equal(JSON.parse(await readFile(join(root, FILE), 'utf8')).products[0].image, undefined);
    assert.match(await readFile(join(root, REPORT), 'utf8'), /el archivo de la foto no está en la carpeta/);
  } finally {
    await removeTree(root);
  }
});

test('placeholderPhotos deja fuera una foto por el sha256 de sus bytes o por el que la descarga dice de ella', async () => {
  const { root, folder, rows } = await project(3);
  try {
    const bytes = createHash('sha256').update(await readFile(join(folder, 'imagenes', 'sin-1.jpg'))).digest('hex');
    const declared = '9'.repeat(64);
    rows[1] = { ...rows[1], images: [{ ...rows[1].images[0], sha256: declared }] };
    await writeRows(folder, rows);
    const result = await run(root, folder, { module: module({ placeholderPhotos: [bytes, declared] }) });
    assert.equal(result.ok, true, result.lines.join('\n'));
    const data = JSON.parse(await readFile(join(root, FILE), 'utf8'));
    assert.deepEqual(data.products.map(product => Boolean(product.image)), [false, false, true]);
  } finally {
    await removeTree(root);
  }
});

// Una ficha ya publicada nunca se borra porque una descarga la trae vacía. Las pruebas siguen el enunciado: una ficha
// nueva vacía se retiene; una publicada que vuelve vacía queda byte por byte con su foto, contada entre las conservadas
// con el motivo «la descarga no trajo datos del producto»; una publicada que vuelve con datos se actualiza.
const EMPTY_DOWNLOAD = 'la descarga no trajo datos del producto';
const NO_DATA = 'la página no publica datos del producto';
/** Una fila sin descripción, características, especificaciones ni foto: solo nombre, código y categoría. */
const emptied = ({ summary: _summary, features: _features, specs: _specs, images: _images, ...rest }) => rest;
const recordText = (text, id) => JSON.stringify(JSON.parse(text).products.find(product => product.id === id));

test('una ficha nueva que llega vacía se retiene; la ficha publicada que vuelve vacía en la misma corrida no', async () => {
  const { root, folder, rows } = await project(4);
  try {
    await writeRows(folder, rows.slice(0, 3));
    assert.equal((await run(root, folder)).ok, true);
    // El 4 es nuevo y llega vacío; el 2, ya publicado, también.
    await writeRows(folder, [rows[0], emptied(rows[1]), rows[2], emptied(rows[3])]);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.deepEqual(result.report.held.map(entry => [entry.url, entry.reason]), [[rows[3].url, NO_DATA]]);
    const ids = JSON.parse(await readFile(join(root, FILE), 'utf8')).products.map(product => product.id);
    assert.deepEqual(ids, [1, 2, 3].map(n => `golden-eagle-sin-${n}`));
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-4.webp')), false);
  } finally {
    await removeTree(root);
  }
});

test('una ficha publicada que vuelve vacía de lo bajado se conserva byte por byte con su foto, contada entre las conservadas', async () => {
  const { root, folder, rows } = await project(3);
  try {
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    await writeRows(folder, [rows[0], emptied(rows[1]), rows[2]]);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const text = await readFile(join(root, FILE), 'utf8');
    assert.equal(recordText(text, 'golden-eagle-sin-2'), recordText(before[FILE], 'golden-eagle-sin-2'));
    assert.equal((await readFile(join(root, PHOTOS, 'golden-eagle-sin-2.webp'))).toString('base64'), before[`${PHOTOS}/golden-eagle-sin-2.webp`]);
    // Nada cambia en el archivo, en el manifiesto ni en las fotos: solo el informe dice qué pasó.
    const after = await snapshot(root);
    for (const path of Object.keys(before).filter(path => path !== REPORT)) assert.equal(after[path], before[path], path);
    assert.deepEqual(result.report.held, []);
    assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]), [['golden-eagle-sin-2', EMPTY_DOWNLOAD]]);
    assert.ok(result.lines.includes('Fichas escritas: 3 (con foto: 3; conservadas de antes: 1; reemplazadas: 0; retiradas: 0).'), result.lines.join('\n'));
    assert.match(after[REPORT], /\(conservadas de antes: 1; /);
    assert.match(after[REPORT], /## Conservadas de antes\n\n.*\n\n- Guante sintético 2 SIN-2 \(golden-eagle-sin-2, .*\) — la descarga no trajo datos del producto\n/);
    assert.deepEqual((await validateProject(root)).errors, []);
    // La corrida siguiente, con la misma descarga vacía, no cambia nada.
    assert.deepEqual((await run(root, folder)).written, []);
  } finally {
    await removeTree(root);
  }
});

test('una ficha publicada que vuelve de lo bajado con datos se actualiza, y no se cuenta como conservada', async () => {
  const { root, folder, rows } = await project(3);
  try {
    assert.equal((await run(root, folder)).ok, true);
    // El 2 vuelve sin foto ni características, con otra frase: es lo que la página publica ahora.
    const { images: _images, features: _features, ...changed } = rows[1];
    await writeRows(folder, [rows[0], { ...changed, summary: 'Otra frase sintética del guante 2.' }, rows[2]]);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const record = JSON.parse(await readFile(join(root, FILE), 'utf8')).products.find(product => product.id === 'golden-eagle-sin-2');
    assert.equal(record.description, 'Otra frase sintética del guante 2.');
    assert.equal(record.image, undefined);
    assert.equal(record.characteristics, undefined);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')), false);
    assert.deepEqual(result.report.kept, []);
    assert.deepEqual(result.report.held, []);
  } finally {
    await removeTree(root);
  }
});

test('una ficha conservada de antes sin datos sigue conservada: el producto que ya no está en lo bajado no se retiene', async () => {
  const { root, folder, rows } = await project(5);
  try {
    // El 1 publica solo su foto, y la configuración la quita: se escribe sin foto y sin ningún otro dato.
    const reason = 'El fabricante pidió quitar la foto sintética.';
    const takedown = { module: module({ withoutPhoto: [{ model: 'SIN-1', reason }] }) };
    await writeRows(folder, [{ ...emptied(rows[0]), images: rows[0].images }, ...rows.slice(1)]);
    assert.equal((await run(root, folder, takedown)).ok, true);
    // Después el 1 ya no está en lo bajado: su ficha, que no lleva datos, se conserva como estaba.
    await writeRows(folder, rows.slice(1));
    const result = await run(root, folder, takedown);
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.deepEqual(result.report.held, []);
    assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]), [['golden-eagle-sin-1', 'ya no aparece en lo bajado']]);
    const ids = JSON.parse(await readFile(join(root, FILE), 'utf8')).products.map(product => product.id);
    assert.deepEqual(ids, [1, 2, 3, 4, 5].map(n => `golden-eagle-sin-${n}`));
  } finally {
    await removeTree(root);
  }
});

test('withoutPhoto quita la foto de una ficha cuya página solo publica su foto, y el producto queda con el pictograma', async () => {
  const { root, folder, rows } = await project(4);
  try {
    // 1: solo su foto, nombrada en withoutPhoto. 2: solo su foto, sin withoutPhoto. 3: nada, nombrada en withoutPhoto.
    const reason = 'El fabricante pidió quitar la foto sintética.';
    await writeRows(folder, [{ ...emptied(rows[0]), images: rows[0].images }, { ...emptied(rows[1]), images: rows[1].images }, emptied(rows[2]), rows[3]]);
    const result = await run(root, folder, { module: module({ withoutPhoto: [{ model: 'SIN-1', reason }, { model: 'SIN-3', reason }] }) });
    assert.equal(result.ok, true, result.lines.join('\n'));
    const products = JSON.parse(await readFile(join(root, FILE), 'utf8')).products;
    assert.deepEqual(products.map(product => [product.id, Boolean(product.image)]), [['golden-eagle-sin-1', false], ['golden-eagle-sin-2', true], ['golden-eagle-sin-4', true]]);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-1.webp')), false);
    // La página del 3 no publica ningún dato: se retiene, con o sin withoutPhoto.
    assert.deepEqual(result.report.held.map(entry => [entry.url, entry.reason]), [[rows[2].url, NO_DATA]]);
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('withoutPhoto quita la foto también de una ficha conservada de antes, la que ya no está en lo bajado y la que vuelve vacía', async () => {
  const { root, folder, rows } = await project(5);
  try {
    assert.equal((await run(root, folder)).ok, true);
    const reason = 'El fabricante pidió quitar la foto sintética.';
    // El 1 ya no está en lo bajado y el 2 vuelve vacío: los dos se conservan, sin foto.
    await writeRows(folder, [emptied(rows[1]), ...rows.slice(2)]);
    const result = await run(root, folder, { module: module({ withoutPhoto: [{ model: 'SIN-1', reason }, { model: 'SIN-2', reason }] }) });
    assert.equal(result.ok, true, result.lines.join('\n'));
    const products = JSON.parse(await readFile(join(root, FILE), 'utf8')).products;
    assert.deepEqual(products.map(product => [product.id, Boolean(product.image)]), [[1, false], [2, false], [3, true], [4, true], [5, true]].map(([n, photo]) => [`golden-eagle-sin-${n}`, photo]));
    assert.ok(!existsSync(join(root, PHOTOS, 'golden-eagle-sin-1.webp')) && !existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')));
    assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]), [['golden-eagle-sin-1', 'ya no aparece en lo bajado'], ['golden-eagle-sin-2', EMPTY_DOWNLOAD]]);
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('una entrada de withoutPhoto o de placeholderPhotos que no encuentra ningún producto se dice en la consola y en el informe', async () => {
  const { root, folder } = await project(3);
  try {
    const reason = 'El fabricante pidió quitar la foto sintética.';
    const bytes = createHash('sha256').update(await readFile(join(folder, 'imagenes', 'sin-2.jpg'))).digest('hex');
    // Con la letra O en lugar del cero, una página que no existe, una foto que nadie publica y otra huella: no encuentran nada.
    const wrong = { withoutPhoto: [{ model: 'SIN-1', reason }, { model: 'SIN-O1', reason }, { url: `${SITE}/producto-sintetico/?p=99`, reason }],
      placeholderPhotos: [bytes, `${SITE}/fotos/sin-3.jpg`, `${SITE}/fotos/otra.jpg`, 'a'.repeat(64)] };
    const result = await run(root, folder, { module: module(wrong) });
    assert.equal(result.ok, true, result.lines.join('\n'));
    const warnings = result.lines.filter(line => line.startsWith('Aviso: '));
    assert.deepEqual(warnings, [
      'Aviso: withoutPhoto SIN-O1 no nombra ninguna página leída ni ninguna ficha de antes, y no quitó ninguna foto; revisa el ajuste en scripts/importar/marcas/golden-eagle.mjs.',
      `Aviso: withoutPhoto ${SITE}/producto-sintetico/?p=99 no nombra ninguna página leída ni ninguna ficha de antes, y no quitó ninguna foto; revisa el ajuste en scripts/importar/marcas/golden-eagle.mjs.`,
      `Aviso: placeholderPhotos ${SITE}/fotos/otra.jpg no es la foto principal de ninguna página de lo bajado; revisa el ajuste en scripts/importar/marcas/golden-eagle.mjs.`,
      `Aviso: placeholderPhotos ${'a'.repeat(64)} no es la foto principal de ninguna página de lo bajado; revisa el ajuste en scripts/importar/marcas/golden-eagle.mjs.`,
    ]);
    const report = await readFile(join(root, REPORT), 'utf8');
    const section = report.split('## Fotos de la configuración que no encuentran ningún producto\n\n')[1].split('\n\n')[0].split('\n');
    assert.deepEqual(section, [
      '- withoutPhoto SIN-O1: no nombra ninguna página leída ni ninguna ficha de antes, y no quitó ninguna foto: revisar el ajuste',
      `- withoutPhoto ${SITE}/producto-sintetico/?p=99: no nombra ninguna página leída ni ninguna ficha de antes, y no quitó ninguna foto: revisar el ajuste`,
      `- placeholderPhotos ${SITE}/fotos/otra.jpg: no es la foto principal de ninguna página de lo bajado: revisar el ajuste`,
      `- placeholderPhotos ${'a'.repeat(64)}: no es la foto principal de ninguna página de lo bajado: revisar el ajuste`,
    ]);
    // Las entradas bien escritas sí hicieron su trabajo.
    const products = JSON.parse(await readFile(join(root, FILE), 'utf8')).products;
    assert.deepEqual(products.map(product => Boolean(product.image)), [false, false, false]);
    // Sin entradas que no encuentren nada, la sección dice «Ninguna.» y la consola no avisa.
    const clean = await run(root, folder, { module: module({ withoutPhoto: [{ model: 'SIN-1', reason }] }) });
    assert.equal(clean.lines.some(line => line.startsWith('Aviso: ')), false);
    assert.match(await readFile(join(root, REPORT), 'utf8'), /## Fotos de la configuración que no encuentran ningún producto\n\nNinguna\.\n/);
  } finally {
    await removeTree(root);
  }
});

test('una ficha publicada que vuelve vacía con una foto de relleno se conserva sin foto: la foto de relleno no vuelve de la ficha de antes', async () => {
  const { root, folder, rows } = await project(4);
  try {
    // 1, 2 y 3 publican solo su foto; la de 2 lleva un sha256 declarado distinto del de sus bytes.
    const declared = '9'.repeat(64);
    const photoOnly = [0, 1, 2].map(i => ({ ...emptied(rows[i]), images: rows[i].images }));
    photoOnly[1] = { ...photoOnly[1], images: [{ ...rows[1].images[0], sha256: declared }] };
    await writeRows(folder, [...photoOnly, rows[3]]);
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    assert.ok([1, 2, 3, 4].every(n => before[`${PHOTOS}/golden-eagle-sin-${n}.webp`]));
    // Después su foto pasa a ser de relleno: la de 1 por su dirección, la de 2 por el sha256 declarado y la de 3 por el de sus bytes.
    const bytes = createHash('sha256').update(await readFile(join(folder, 'imagenes', 'sin-3.jpg'))).digest('hex');
    const fills = { module: module({ placeholderPhotos: [rows[0].images[0].url, declared, bytes] }) };
    const result = await run(root, folder, fills);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const text = await readFile(join(root, FILE), 'utf8');
    for (const n of [1, 2, 3]) {
      const id = `golden-eagle-sin-${n}`;
      const { image: _image, ...rest } = JSON.parse(recordText(before[FILE], id));
      assert.equal(recordText(text, id), JSON.stringify(rest), id);
      assert.equal(existsSync(join(root, PHOTOS, `${id}.webp`)), false, id);
    }
    assert.ok(JSON.parse(recordText(text, 'golden-eagle-sin-4')).image);
    assert.deepEqual(result.report.held, []);
    assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]), [1, 2, 3].map(n => [`golden-eagle-sin-${n}`, EMPTY_DOWNLOAD]));
    assert.ok(result.lines.includes('Fichas escritas: 4 (con foto: 1; conservadas de antes: 3; reemplazadas: 0; retiradas: 0).'), result.lines.join('\n'));
    assert.equal(result.lines.some(line => line.startsWith('Aviso: ')), false, result.lines.join('\n'));
    assert.deepEqual((await validateProject(root)).errors, []);
    // La corrida siguiente, con la misma descarga y la misma configuración, no cambia nada.
    assert.deepEqual((await run(root, folder, fills)).written, []);
  } finally {
    await removeTree(root);
  }
});

// Una versión de esta vez que el validador del catálogo rechaza: la dirección de su página pasa de 2,000 caracteres con
// un fragmento, que no cambia de página.
const KEPT_REJECTED = 'el validador del catálogo rechaza su versión de esta vez: el motivo está entre las retenidas';
const rejected = item => ({ ...item, url: `${item.url}#${'f'.repeat(2000)}` });

test('una ficha publicada cuya versión de esta vez rechaza el validador se conserva byte por byte con su foto, y el rechazo sigue entre las retenidas', async () => {
  const { root, folder, rows } = await project(4);
  try {
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    // 2 vuelve con el mismo código, otra frase y otra foto; 3, con otro código en la misma página (su ficha iba a
    // reemplazar a la de antes). Lo que se conserva es lo de antes, no lo de esta vez.
    await writeFile(join(folder, 'imagenes', 'sin-2.jpg'), await sharp({ create: { width: 640, height: 480, channels: 3, background: { r: 250, g: 10, b: 10 } } }).jpeg().toBuffer());
    await writeRows(folder, [rows[0], rejected({ ...rows[1], summary: 'Otra frase sintética del guante 2.' }), rejected({ ...rows[2], codes: [{ label: 'Código', value: 'SIN-3B' }] }), rows[3]]);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const after = await snapshot(root);
    for (const path of Object.keys(before).filter(path => path !== REPORT)) assert.equal(after[path], before[path], path);
    assert.deepEqual(Object.keys(after), Object.keys(before));
    assert.deepEqual(result.report.held.map(entry => [entry.url, entry.reason.split(':')[0]]), [rejected(rows[1]).url, rejected(rows[2]).url].map(url => [url, 'el validador del catálogo la rechaza']));
    assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]).sort(), [2, 3].map(n => [`golden-eagle-sin-${n}`, KEPT_REJECTED]));
    assert.deepEqual(result.report.replaced, []);
    assert.ok(result.lines.includes('Fichas escritas: 4 (con foto: 4; conservadas de antes: 2; reemplazadas: 0; retiradas: 0).'), result.lines.join('\n'));
    assert.match(result.lines.join('\n'), /retenidas: 2 /);
    assert.match(after[REPORT], new RegExp(`- Guante sintético 2 SIN-2 \\(golden-eagle-sin-2, [^)]*\\) — ${KEPT_REJECTED}\n`));
    assert.deepEqual((await validateProject(root)).errors, []);
    assert.deepEqual((await run(root, folder)).written, []);
    // La ficha conservada sigue a la configuración, como cualquier conservada: withoutPhoto le quita la foto, nunca el producto.
    const takedown = await run(root, folder, { module: module({ withoutPhoto: [{ model: 'SIN-2', reason: 'El fabricante pidió quitar la foto sintética.' }] }) });
    assert.equal(takedown.ok, true, takedown.lines.join('\n'));
    assert.equal(JSON.parse(recordText(await readFile(join(root, FILE), 'utf8'), 'golden-eagle-sin-2')).image, undefined);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')), false);
    assert.deepEqual(takedown.report.kept.map(entry => [entry.id, entry.reason]).sort(), [2, 3].map(n => [`golden-eagle-sin-${n}`, KEPT_REJECTED]));
  } finally {
    await removeTree(root);
  }
});

test('una ficha nueva que rechaza el validador solo se retiene: no hay ficha de antes que conservar', async () => {
  const { root, folder, rows } = await project(3);
  try {
    await writeRows(folder, rows.slice(0, 2));
    assert.equal((await run(root, folder)).ok, true);
    await writeRows(folder, [rows[0], rows[1], rejected(rows[2])]);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.deepEqual(result.report.held.map(entry => [entry.url, entry.reason.split(':')[0]]), [[rejected(rows[2]).url, 'el validador del catálogo la rechaza']]);
    assert.deepEqual(result.report.kept, []);
    assert.deepEqual(JSON.parse(await readFile(join(root, FILE), 'utf8')).products.map(product => product.id), [1, 2].map(n => `golden-eagle-sin-${n}`));
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-3.webp')), false);
  } finally {
    await removeTree(root);
  }
});

test('una ficha publicada cuya página se leyó y esta vez quedó retenida se conserva con el motivo que lo dice', async () => {
  const { root, folder, rows } = await project(5);
  try {
    assert.equal((await run(root, folder)).ok, true);
    // La página de 2 se lee, pero su categoría del fabricante no está en la tabla: queda retenida.
    await writeRows(folder, [rows[0], { ...rows[1], categories: ['Categoría sintética sin tabla'] }, ...rows.slice(2)]);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.deepEqual(result.report.held.map(entry => entry.url), [rows[1].url]);
    assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]), [['golden-eagle-sin-2', 'su página se leyó y esta vez quedó retenida: el motivo está entre las retenidas']]);
    assert.ok(existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')));
  } finally {
    await removeTree(root);
  }
});

test('una entrada de withoutPhoto que nombra solo una ficha conservada de antes, o de placeholderPhotos igual solo al sha256 declarado, no se avisa', async () => {
  const { root, folder, rows } = await project(5);
  try {
    assert.equal((await run(root, folder)).ok, true);
    const reason = 'El fabricante pidió quitar la foto sintética.';
    // 1 ya no está en lo bajado: solo su ficha de antes lo nombra. 2 declara un sha256 distinto del de sus bytes.
    const declared = '9'.repeat(64);
    await writeRows(folder, [{ ...rows[1], images: [{ ...rows[1].images[0], sha256: declared }] }, ...rows.slice(2)]);
    const result = await run(root, folder, { module: module({ withoutPhoto: [{ model: 'SIN-1', reason }], placeholderPhotos: [declared] }) });
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.deepEqual(result.lines.filter(line => line.startsWith('Aviso: ')), []);
    assert.match(await readFile(join(root, REPORT), 'utf8'), /## Fotos de la configuración que no encuentran ningún producto\n\nNinguna\.\n/);
    // Las dos hicieron su trabajo: 1 se conserva sin foto y 2 se escribe sin la de relleno.
    const products = JSON.parse(await readFile(join(root, FILE), 'utf8')).products;
    assert.deepEqual(products.map(product => [product.id, Boolean(product.image)]), [[1, false], [2, false], [3, true], [4, true], [5, true]].map(([n, photo]) => [`golden-eagle-sin-${n}`, photo]));
  } finally {
    await removeTree(root);
  }
});

// Una ficha de esta vez que iba a quitar una ficha publicada y que al final no se escribe no quita nada: la de su misma
// página con otro código, o la de otra página con su mismo nombre, se conserva.
const KEPT_GONE = 'ya no aparece en lo bajado';

test('una página publicada que vuelve vacía y con otro código conserva su ficha de antes con su foto; la nueva se retiene y nada se cuenta como reemplazado', async () => {
  const { root, folder, rows } = await project(4);
  try {
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    // 3 vuelve con otro código y sin ningún dato; 2, con otro código y solo una foto que la configuración dice de relleno.
    const other = (item, code) => ({ ...item, codes: [{ label: 'Código', value: code }] });
    await writeRows(folder, [rows[0], { ...other(emptied(rows[1]), 'SIN-2X'), images: rows[1].images }, other(emptied(rows[2]), 'SIN-3X'), rows[3]]);
    const fills = { module: module({ placeholderPhotos: [rows[1].images[0].url] }) };
    const result = await run(root, folder, fills);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const text = await readFile(join(root, FILE), 'utf8');
    assert.deepEqual(JSON.parse(text).products.map(product => product.id), [1, 2, 3, 4].map(n => `golden-eagle-sin-${n}`));
    // 3: byte por byte, con su foto.
    assert.equal(recordText(text, 'golden-eagle-sin-3'), recordText(before[FILE], 'golden-eagle-sin-3'));
    assert.equal((await readFile(join(root, PHOTOS, 'golden-eagle-sin-3.webp'))).toString('base64'), before[`${PHOTOS}/golden-eagle-sin-3.webp`]);
    // 2: la de antes, sin la foto: la que su página publica esta vez es de relleno.
    const { image: _image, ...without } = JSON.parse(recordText(before[FILE], 'golden-eagle-sin-2'));
    assert.equal(recordText(text, 'golden-eagle-sin-2'), JSON.stringify(without));
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')), false);
    for (const id of ['golden-eagle-sin-2x', 'golden-eagle-sin-3x']) assert.equal(existsSync(join(root, PHOTOS, `${id}.webp`)), false, id);
    assert.deepEqual(result.report.held.map(entry => [entry.url, entry.reason]).sort(), [[rows[1].url, NO_DATA], [rows[2].url, NO_DATA]]);
    assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]).sort(), [2, 3].map(n => [`golden-eagle-sin-${n}`, EMPTY_DOWNLOAD]));
    assert.deepEqual(result.report.replaced, []);
    assert.ok(result.lines.includes('Fichas escritas: 4 (con foto: 3; conservadas de antes: 2; reemplazadas: 0; retiradas: 0).'), result.lines.join('\n'));
    const report = await readFile(join(root, REPORT), 'utf8');
    assert.doesNotMatch(report, /## Reemplazadas/);
    assert.match(report, /- Guante sintético 3 SIN-3 \(golden-eagle-sin-3, [^)]*\) — la descarga no trajo datos del producto\n/);
    assert.deepEqual((await validateProject(root)).errors, []);
    // La corrida siguiente, con la misma descarga y la misma configuración, no cambia nada.
    assert.deepEqual((await run(root, folder, fills)).written, []);
    // Cuando la página vuelve con datos y el código nuevo, la ficha nueva sí reemplaza a la de antes.
    await writeRows(folder, [rows[0], rows[1], other(rows[2], 'SIN-3X'), rows[3]]);
    const back = await run(root, folder);
    assert.equal(back.ok, true, back.lines.join('\n'));
    assert.deepEqual(back.report.replaced.map(entry => [entry.id, entry.by]), [['golden-eagle-sin-3', 'golden-eagle-sin-3x']]);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-3.webp')), false);
  } finally {
    await removeTree(root);
  }
});

test('una ficha publicada cuyo nombre lleva un producto de otra página se conserva si ese producto no se escribe: vacío o rechazado por el validador', async () => {
  const { root, folder, rows } = await project(4);
  try {
    // El título de 2 lleva su código y el de 9: el producto 9, en otra página, puede tener el mismo nombre.
    const shared = 'Guante sintético SIN-2 SIN-9';
    const nine = { ...row(9), title: shared, images: rows[3].images };
    await writeRows(folder, [rows[0], { ...rows[1], title: shared }, rows[2], rows[3]]);
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    assert.match(before[FILE], new RegExp(`"name": "${shared}"`));
    // La página de 2 ya no está, y la de 9 llega vacía (primero) o con una dirección que el validador rechaza (después).
    for (const [label, nueve, reason] of [['vacía', emptied(nine), NO_DATA], ['rechazada', rejected(nine), 'el validador del catálogo la rechaza']]) {
      await writeRows(folder, [rows[0], rows[2], rows[3], nueve]);
      const result = await run(root, folder);
      assert.equal(result.ok, true, `${label}: ${result.lines.join('\n')}`);
      const text = await readFile(join(root, FILE), 'utf8');
      assert.deepEqual(JSON.parse(text).products.map(product => product.id), [1, 2, 3, 4].map(n => `golden-eagle-sin-${n}`), label);
      assert.equal(recordText(text, 'golden-eagle-sin-2'), recordText(before[FILE], 'golden-eagle-sin-2'), label);
      assert.equal((await readFile(join(root, PHOTOS, 'golden-eagle-sin-2.webp'))).toString('base64'), before[`${PHOTOS}/golden-eagle-sin-2.webp`], label);
      assert.deepEqual(result.report.held.map(entry => [entry.url, entry.reason.split(':')[0]]), [[nueve.url, reason]], label);
      assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]), [['golden-eagle-sin-2', KEPT_GONE]], label);
      assert.ok(result.lines.includes('Fichas escritas: 4 (con foto: 4; conservadas de antes: 1; reemplazadas: 0; retiradas: 0).'), `${label}: ${result.lines.join('\n')}`);
      assert.deepEqual((await validateProject(root)).errors, [], label);
    }
    // Cuando el producto 9 sí se escribe, la ficha de antes con su nombre se quita, como antes, y el informe lo dice.
    await writeRows(folder, [rows[0], rows[2], rows[3], nine]);
    const written = await run(root, folder);
    assert.equal(written.ok, true, written.lines.join('\n'));
    assert.deepEqual(JSON.parse(await readFile(join(root, FILE), 'utf8')).products.map(product => product.id), [1, 3, 4, 9].map(n => `golden-eagle-sin-${n}`));
    assert.deepEqual(written.report.held.map(entry => entry.reason), ['la ficha de antes (golden-eagle-sin-2) tiene el nombre de un producto de esta vez; se quita la de antes']);
    assert.deepEqual(written.report.kept, []);
  } finally {
    await removeTree(root);
  }
});

test('una ficha publicada cuya página no respondió y cuyo nombre lleva un producto vacío de otra página se conserva, dicha una vez con su página', async () => {
  // 21 productos: una página de 21 que no responde queda bajo el tope de la revisión de lo bajado.
  const { root, folder, rows } = await project(21);
  try {
    const shared = 'Guante sintético SIN-2 SIN-22';
    const others = rows.filter((_, index) => index !== 1);
    await writeRows(folder, [{ ...rows[1], title: shared }, ...others]);
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    await writeRows(folder, [{ ...rows[1], title: shared, status: 500 }, ...others, emptied({ ...row(22), title: shared })]);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.equal(recordText(await readFile(join(root, FILE), 'utf8'), 'golden-eagle-sin-2'), recordText(before[FILE], 'golden-eagle-sin-2'));
    assert.ok(existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')));
    assert.deepEqual(result.report.failedPages.map(page => [page.url, page.kept]), [[rows[1].url, 'golden-eagle-sin-2']]);
    assert.deepEqual(result.report.kept, []);
    assert.deepEqual(result.report.held.map(entry => [entry.url, entry.reason]), [[row(22).url, NO_DATA]]);
    assert.ok(result.lines.includes('Fichas escritas: 21 (con foto: 21; conservadas de antes: 1; reemplazadas: 0; retiradas: 0).'), result.lines.join('\n'));
  } finally {
    await removeTree(root);
  }
});

test('una ficha de antes que vuelve porque su página llegó vacía con otro código sigue lo que la configuración decide: retirada, sin foto, y contada entre las retiradas', async () => {
  const { root, folder, rows } = await project(3);
  try {
    assert.equal((await run(root, folder)).ok, true);
    await writeRows(folder, [rows[0], rows[1], { ...emptied(rows[2]), codes: [{ label: 'Código', value: 'SIN-3X' }] }]);
    const retire = { module: module({ retired: [{ model: 'SIN-3', reason: 'El negocio dejó de ofrecer el guante sintético.' }] }) };
    const result = await run(root, folder, retire);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const record = JSON.parse(recordText(await readFile(join(root, FILE), 'utf8'), 'golden-eagle-sin-3'));
    assert.equal(record.status, 'retired');
    assert.equal(record.image, undefined);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-3.webp')), false);
    assert.deepEqual(result.report.retired, ['golden-eagle-sin-3']);
    assert.deepEqual(result.report.retiredWithoutRecord, []);
    assert.ok(result.lines.includes('Fichas escritas: 3 (con foto: 2; conservadas de antes: 1; reemplazadas: 0; retiradas: 1).'), result.lines.join('\n'));
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

// La ficha publicada cuyo nombre lleva esta vez el producto de otra página vuelve también cuando ese producto ya tenía
// su propia ficha publicada y no se escribe esta vez: las dos se conservan, cada una con su motivo.
test('una ficha publicada cuyo nombre lleva un producto que ya tenía su ficha se conserva si ese producto vuelve vacío', async () => {
  const { root, folder, rows } = await project(5);
  try {
    const shared = 'Guante sintético SIN-2 SIN-5';
    await writeRows(folder, [rows[0], { ...rows[1], title: shared }, rows[2], rows[3], rows[4]]);
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    // La página de 2 ya no está; la de 5 vuelve sin datos y con el nombre que tenía 2.
    await writeRows(folder, [rows[0], rows[2], rows[3], { ...emptied(rows[4]), title: shared }]);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const text = await readFile(join(root, FILE), 'utf8');
    assert.deepEqual(JSON.parse(text).products.map(product => product.id), [1, 2, 3, 4, 5].map(n => `golden-eagle-sin-${n}`));
    for (const n of [2, 5]) {
      const id = `golden-eagle-sin-${n}`;
      assert.equal(recordText(text, id), recordText(before[FILE], id), id);
      assert.equal((await readFile(join(root, PHOTOS, `${id}.webp`))).toString('base64'), before[`${PHOTOS}/${id}.webp`], id);
    }
    assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]).sort(), [['golden-eagle-sin-2', KEPT_GONE], ['golden-eagle-sin-5', EMPTY_DOWNLOAD]]);
    assert.deepEqual(result.report.held, []);
    assert.ok(result.lines.includes('Fichas escritas: 5 (con foto: 5; conservadas de antes: 2; reemplazadas: 0; retiradas: 0).'), result.lines.join('\n'));
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('una ficha publicada cuyo nombre lleva un producto que ya tenía su ficha se conserva si el validador rechaza la versión de ese producto', async () => {
  const { root, folder, rows } = await project(5);
  try {
    const shared = 'Guante sintético SIN-2 SIN-5';
    await writeRows(folder, [rows[0], { ...rows[1], title: shared }, rows[2], rows[3], rows[4]]);
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    // La página de 2 ya no está; la de 5 vuelve con datos, con el nombre que tenía 2 y con una dirección que el validador rechaza.
    await writeRows(folder, [rows[0], rows[2], rows[3], rejected({ ...rows[4], title: shared })]);
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const after = await snapshot(root);
    for (const path of Object.keys(before).filter(path => path !== REPORT)) assert.equal(after[path], before[path], path);
    assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]).sort(), [['golden-eagle-sin-2', KEPT_GONE], ['golden-eagle-sin-5', KEPT_REJECTED]]);
    assert.deepEqual(result.report.held.map(entry => [entry.url, entry.reason.split(':')[0]]), [[rejected(rows[4]).url, 'el validador del catálogo la rechaza']]);
    assert.ok(result.lines.includes('Fichas escritas: 5 (con foto: 5; conservadas de antes: 2; reemplazadas: 0; retiradas: 0).'), result.lines.join('\n'));
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('una ficha publicada que vuelve por su nombre guarda su foto aunque la que publica la página del otro producto sea de relleno', async () => {
  const { root, folder, rows } = await project(5);
  try {
    const shared = 'Guante sintético SIN-2 SIN-5';
    // El producto 5 es nuevo: la primera corrida no lo tiene.
    await writeRows(folder, [rows[0], { ...rows[1], title: shared }, rows[2], rows[3]]);
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    // La página de 2 ya no está; la de 5 llega con el nombre que tenía 2 y solo con su foto, que la configuración dice de relleno.
    await writeRows(folder, [rows[0], rows[2], rows[3], { ...emptied(rows[4]), title: shared, images: rows[4].images }]);
    const fills = { module: module({ placeholderPhotos: [rows[4].images[0].url] }) };
    const result = await run(root, folder, fills);
    assert.equal(result.ok, true, result.lines.join('\n'));
    const text = await readFile(join(root, FILE), 'utf8');
    assert.deepEqual(JSON.parse(text).products.map(product => product.id), [1, 2, 3, 4].map(n => `golden-eagle-sin-${n}`));
    assert.equal(recordText(text, 'golden-eagle-sin-2'), recordText(before[FILE], 'golden-eagle-sin-2'));
    assert.ok(JSON.parse(recordText(text, 'golden-eagle-sin-2')).image);
    assert.equal((await readFile(join(root, PHOTOS, 'golden-eagle-sin-2.webp'))).toString('base64'), before[`${PHOTOS}/golden-eagle-sin-2.webp`]);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-5.webp')), false);
    assert.deepEqual(result.report.kept.map(entry => [entry.id, entry.reason]), [['golden-eagle-sin-2', KEPT_GONE]]);
    assert.deepEqual(result.report.held.map(entry => [entry.url, entry.reason]), [[rows[4].url, NO_DATA]]);
    assert.ok(result.lines.includes('Fichas escritas: 4 (con foto: 4; conservadas de antes: 1; reemplazadas: 0; retiradas: 0).'), result.lines.join('\n'));
    assert.equal(result.lines.some(line => line.startsWith('Aviso: ')), false, result.lines.join('\n'));
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

// Retirar es un acto de quien dirige el proyecto: `retired` decide sobre una página o un nombre, y es lo único que puede
// quitar del archivo una ficha publicada cuya página vuelve vacía o cuyo nombre lleva una ficha retirada.
const RETIRE_REASON = 'El negocio dejó de ofrecer el guante sintético.';

test('una página publicada que vuelve vacía con un código nuevo que la configuración retira reemplaza su ficha de antes por la retirada', async () => {
  const { root, folder, rows } = await project(3);
  try {
    assert.equal((await run(root, folder)).ok, true);
    await writeRows(folder, [rows[0], rows[1], { ...emptied(rows[2]), codes: [{ label: 'Código', value: 'SIN-3X' }] }]);
    const result = await run(root, folder, { module: module({ retired: [{ model: 'SIN-3X', reason: RETIRE_REASON }] }) });
    assert.equal(result.ok, true, result.lines.join('\n'));
    const products = JSON.parse(await readFile(join(root, FILE), 'utf8')).products;
    assert.deepEqual(products.map(product => [product.id, product.status, Boolean(product.image)]),
      [['golden-eagle-sin-1', 'approved', true], ['golden-eagle-sin-2', 'approved', true], ['golden-eagle-sin-3x', 'retired', false]]);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-3.webp')), false);
    assert.deepEqual(result.report.replaced.map(entry => [entry.id, entry.by]), [['golden-eagle-sin-3', 'golden-eagle-sin-3x']]);
    assert.deepEqual(result.report.kept, []);
    assert.deepEqual(result.report.held, []);
    assert.deepEqual(result.report.retired, ['golden-eagle-sin-3x']);
    assert.ok(result.lines.includes('Fichas escritas: 3 (con foto: 2; conservadas de antes: 0; reemplazadas: 1; retiradas: 1).'), result.lines.join('\n'));
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('una ficha retirada de otra página que lleva el nombre de una ficha publicada la quita del archivo', async () => {
  const { root, folder, rows } = await project(4);
  try {
    const shared = 'Guante sintético SIN-2 SIN-9';
    await writeRows(folder, [rows[0], { ...rows[1], title: shared }, rows[2], rows[3]]);
    assert.equal((await run(root, folder)).ok, true);
    // La página de 2 ya no está; el producto 9, de otra página, lleva su nombre y la configuración lo retira.
    await writeRows(folder, [rows[0], rows[2], rows[3], { ...row(9), title: shared, images: rows[3].images }]);
    const result = await run(root, folder, { module: module({ retired: [{ model: 'SIN-9', reason: RETIRE_REASON }] }) });
    assert.equal(result.ok, true, result.lines.join('\n'));
    const products = JSON.parse(await readFile(join(root, FILE), 'utf8')).products;
    assert.deepEqual(products.map(product => [product.id, product.status, product.name]), [
      ['golden-eagle-sin-1', 'approved', 'Guante sintético 1 SIN-1'], ['golden-eagle-sin-3', 'approved', 'Guante sintético 3 SIN-3'],
      ['golden-eagle-sin-4', 'approved', 'Guante sintético 4 SIN-4'], ['golden-eagle-sin-9', 'retired', shared]]);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')), false);
    assert.deepEqual(result.report.held.map(entry => entry.reason), ['la ficha de antes (golden-eagle-sin-2) tiene el nombre de un producto de esta vez; se quita la de antes']);
    assert.deepEqual(result.report.kept, []);
    assert.deepEqual(result.report.retired, ['golden-eagle-sin-9']);
    assert.ok(result.lines.includes('Fichas escritas: 4 (con foto: 3; conservadas de antes: 0; reemplazadas: 0; retiradas: 1).'), result.lines.join('\n'));
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

// Dos fichas que llevarían el mismo nombre: la publicada que vuelve porque la versión de esta vez de su página no se
// escribe, y el producto de otra página que esta vez lleva su nombre. La orden se detiene, no escribe ni borra nada, y
// dice cuáles son, de qué páginas y qué hacer.
const TWINS = 'Guante sintético SIN-2 SIN-4';
const twinsRun = async (root, folder, rows, second, extra = {}) => {
  await writeRows(folder, [rows[0], second, rows[2], { ...rows[3], title: TWINS }]);
  return run(root, folder, extra);
};
const page = n => `${SITE}/producto-sintetico/?p=${n}`;

test('dos fichas que llevarían el mismo nombre detienen la orden sin escribir ni borrar nada, y el mensaje dice cuáles, de qué páginas y qué hacer', async () => {
  const { root, folder, rows } = await project(4);
  try {
    await writeRows(folder, [rows[0], { ...rows[1], title: TWINS }, rows[2], rows[3]]);
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    // La página de 2 vuelve sin datos y con otro código; el producto 4, de otra página, lleva esta vez el nombre de 2.
    const empty = { ...emptied(rows[1]), title: 'Guante sintético SIN-2X SIN-4', codes: [{ label: 'Código', value: 'SIN-2X' }] };
    const result = await twinsRun(root, folder, rows, empty);
    assert.equal(result.ok, false);
    assert.deepEqual(result.lines, [
      'La importación de Golden Eagle se detiene y no escribe nada:',
      `- Dos fichas de Golden Eagle llevarían el mismo nombre, «Guante sintético SIN-2 SIN-4»: golden-eagle-sin-2 (${page(2)}) y golden-eagle-sin-4 (${page(4)}). golden-eagle-sin-2 es la ficha publicada de su página y se conserva porque esta vez su página no trajo datos del producto; golden-eagle-sin-4, de otra página, lleva esta vez ese nombre. El sitio no publica dos productos con el mismo nombre: no se escribe nada y no se borra nada. Mira las dos páginas en lo bajado. Si el producto que la página de golden-eagle-sin-2 da esta vez ya no se ofrece, retíralo con retired en scripts/importar/marcas/golden-eagle.mjs ({ model: 'SIN-2X' }) y vuelve a correr la orden: la ficha de antes se quita y golden-eagle-sin-4 se escribe con ese nombre. Si no, espera a la siguiente descarga: cuando esa página vuelva con datos, su ficha de esta vez reemplaza a la de antes.`,
    ]);
    assert.deepEqual(await snapshot(root), before);
    // Lo que el mensaje dice que hacer resuelve la detención: la siguiente descarga con datos en esa página…
    const nextDownload = await twinsRun(root, folder, rows, { ...rows[1], title: 'Guante sintético SIN-2X SIN-4', codes: [{ label: 'Código', value: 'SIN-2X' }] }, { simulate: true });
    assert.equal(nextDownload.ok, true, nextDownload.lines.join('\n'));
    // …o retirar el código que esa página da esta vez.
    const retire = await twinsRun(root, folder, rows, empty, { module: module({ retired: [{ model: 'SIN-2X', reason: RETIRE_REASON }] }) });
    assert.equal(retire.ok, true, retire.lines.join('\n'));
    const products = JSON.parse(await readFile(join(root, FILE), 'utf8')).products;
    assert.deepEqual(products.map(product => [product.id, product.status, product.name]), [
      ['golden-eagle-sin-1', 'approved', 'Guante sintético 1 SIN-1'], ['golden-eagle-sin-2x', 'retired', 'Guante sintético SIN-2X SIN-4'],
      ['golden-eagle-sin-3', 'approved', 'Guante sintético 3 SIN-3'], ['golden-eagle-sin-4', 'approved', TWINS]]);
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-2.webp')), false);
    assert.deepEqual((await validateProject(root)).errors, []);
  } finally {
    await removeTree(root);
  }
});

test('dos fichas que llevarían el mismo nombre porque el validador rechaza la versión de esta vez: el mensaje dice el rechazo, y retirar una no basta', async () => {
  const { root, folder, rows } = await project(4);
  try {
    await writeRows(folder, [rows[0], { ...rows[1], title: TWINS }, rows[2], rows[3]]);
    assert.equal((await run(root, folder)).ok, true);
    const before = await snapshot(root);
    const second = rejected({ ...rows[1], title: 'Guante sintético SIN-2X SIN-4', codes: [{ label: 'Código', value: 'SIN-2X' }] });
    const start = `- Dos fichas de Golden Eagle llevarían el mismo nombre, «Guante sintético SIN-2 SIN-4»: golden-eagle-sin-2 (${page(2)}) y golden-eagle-sin-4 (${page(4)}). golden-eagle-sin-2 es la ficha publicada de su página y se conserva porque el validador del catálogo rechaza la versión que su página da esta vez («el validador del catálogo la rechaza: `;
    const end = '»); golden-eagle-sin-4, de otra página, lleva esta vez ese nombre. El sitio no publica dos productos con el mismo nombre: no se escribe nada y no se borra nada. Mira las dos páginas en lo bajado y espera a la siguiente descarga: cuando esa página vuelva con una versión que el validador acepte, su ficha de esta vez reemplaza a la de antes. Retirar una de las dos con retired no basta: una ficha retirada también lleva su nombre.';
    for (const retired of [[], [{ model: 'SIN-2', reason: RETIRE_REASON }], [{ model: 'SIN-4', reason: RETIRE_REASON }], [{ model: 'SIN-2X', reason: RETIRE_REASON }]]) {
      const label = JSON.stringify(retired);
      const result = await twinsRun(root, folder, rows, second, { module: module({ retired }) });
      assert.equal(result.ok, false, label);
      assert.equal(result.lines.length, 2, `${label}: ${result.lines.join('\n')}`);
      assert.ok(result.lines[1].startsWith(start), `${label}: ${result.lines[1]}`);
      assert.ok(result.lines[1].endsWith(end), `${label}: ${result.lines[1]}`);
      assert.match(result.lines[1], /source\.url/, label);
      assert.deepEqual(await snapshot(root), before, label);
    }
  } finally {
    await removeTree(root);
  }
});

test('una página que el lector deja fuera por una decisión de quien dirige el proyecto no se escribe, no se retiene y no conserva su ficha de antes; la clave bajada no cuenta', async () => {
  const { root, folder, rows } = await project(5);
  try {
    assert.equal((await run(root, folder)).ok, true);
    const reason = 'fuera por decisión sintética de prueba (1 de enero de 2026)';
    const reader = item => (item.url === rows[2].url ? { ...item, outByDecision: reason } : item);
    const result = await run(root, folder, { module: { ...module(), reader } });
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.deepEqual(JSON.parse(await readFile(join(root, FILE), 'utf8')).products.map(product => product.id), [1, 2, 4, 5].map(n => `golden-eagle-sin-${n}`));
    assert.equal(existsSync(join(root, PHOTOS, 'golden-eagle-sin-3.webp')), false);
    assert.deepEqual(result.report.outByDecision, [{ title: 'Guante sintético 3', url: rows[2].url, reason }]);
    assert.deepEqual(result.report.held, []);
    assert.deepEqual(result.report.kept, []);
    assert.ok(result.lines.includes('Omitidas: 0 · fuera de las diez categorías del sitio: 0 · fuera por decisión de quien dirige el proyecto: 1 · retenidas: 0 · avisos de la revisión: 0.'), result.lines.join('\n'));
    assert.match(await readFile(join(root, REPORT), 'utf8'), /## Fuera por decisión de quien dirige el proyecto\n\n- fuera por decisión sintética de prueba \(1 de enero de 2026\): 1\n  - Guante sintético 3 \(/);
    assert.deepEqual((await validateProject(root)).errors, []);
    // Solo el lector deja una página fuera: la misma clave en una fila bajada no se lee.
    await writeRows(folder, [rows[0], rows[1], { ...rows[2], outByDecision: reason }, rows[3], rows[4]]);
    const downloaded = await run(root, folder);
    assert.equal(downloaded.ok, true, downloaded.lines.join('\n'));
    assert.deepEqual(downloaded.report.outByDecision, []);
    assert.deepEqual(JSON.parse(await readFile(join(root, FILE), 'utf8')).products.map(product => product.id), [1, 2, 3, 4, 5].map(n => `golden-eagle-sin-${n}`));
  } finally {
    await removeTree(root);
  }
});
