import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { importBrand } from '../scripts/importar/orden.mjs';
import { validateProject, DATA_FILES } from '../scripts/validate-catalog.mjs';
import { emptiedCatalog, makeTree, readJson, readText, removeTree } from './helpers.mjs';

// La orden del importador (scripts/importar/orden.mjs) sobre una copia temporal de los datos del proyecto, con el
// catálogo escrito a mano vaciado y una descarga sintética con sus fotos hechas en la prueba.
const catalog = await readJson('src/data/catalog.json');
const [registryText, brandsText, examplesText] = await Promise.all([DATA_FILES.registry, DATA_FILES.brands, DATA_FILES.examples].map(readText));
const SITE = 'https://www.goldeneagle.com.mx';
const FILE = 'src/data/importado/golden-eagle.json';
const REPORT = 'src/data/importado/golden-eagle.informe.md';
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
/** Lo que hay en los archivos que escribe la orden: el archivo, el informe y cada foto. */
async function snapshot(root) {
  const out = {};
  for (const path of [FILE, REPORT]) out[path] = existsSync(join(root, path)) ? await readFile(join(root, path), 'utf8') : null;
  if (existsSync(join(root, PHOTOS))) for (const name of (await readdir(join(root, PHOTOS))).sort()) out[`${PHOTOS}/${name}`] = (await readFile(join(root, PHOTOS, name))).toString('base64');
  return out;
}

test('una primera importación escribe el archivo, las fotos y el informe, y el proyecto pasa el validador', async () => {
  const { root, folder } = await project();
  try {
    const result = await run(root, folder);
    assert.equal(result.ok, true, result.lines.join('\n'));
    assert.deepEqual(result.written, [...[1, 2, 3, 4, 5].map(n => `${PHOTOS}/golden-eagle-sin-${n}.webp`), FILE, REPORT]);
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
    assert.match(await readFile(join(root, REPORT), 'utf8'), /## Ya no aparecen en lo bajado \(se conservan\)\n\n- Guante sintético 1 SIN-1 \(golden-eagle-sin-1, /);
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
      '- La descarga parece incompleta: esta vez salen 3 fichas de lo bajado y el archivo de golden-eagle tiene 5. Revisa la descarga; si la baja es correcta, vuelve a correr la orden con --aceptar-baja.',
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
    assert.deepEqual(await snapshot(root), { [FILE]: null, [REPORT]: null });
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
    assert.deepEqual(touched, [`${PHOTOS}/golden-eagle-sin-2.webp`, FILE, REPORT]);
    assert.deepEqual(await snapshot(root), before);
    // Sin la falla, cambia lo que cambió y se quita la foto que ya no se usa.
    const result = await run(root, folder);
    assert.deepEqual(result.written, [`${PHOTOS}/golden-eagle-sin-2.webp`, FILE, REPORT, `${PHOTOS}/golden-eagle-sin-4.webp`]);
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
      assert.deepEqual(await snapshot(root), { [FILE]: null, [REPORT]: null });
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
    assert.deepEqual(await snapshot(root), { [FILE]: null, [REPORT]: null });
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
