import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { brandSummary, photoSummary, registrySummary, validateProject, DATA_FILES } from '../scripts/validate-catalog.mjs';
import { photoSourceErrors } from '../src/lib/catalog-policy.mjs';
import { emptiedCatalog, importedManifest, loadProjectData, makeTree, png, readText, removeTree, ROOT } from './helpers.mjs';

// El validador (`npm run validate:catalog`) corrido sobre una carpeta temporal con los datos del repositorio y un
// catálogo y unas fotos sintéticas. Datos exclusivamente de prueba.
const { catalog } = await loadProjectData();
/** Solo las fichas escritas a mano, sin las de src/data/importado/. */
const handCatalog = JSON.parse(await readText('src/data/catalog.json'));
const [registryText, brandsText, examplesText] = await Promise.all([readText(DATA_FILES.registry), readText(DATA_FILES.brands), readText(DATA_FILES.examples)]);

const product = (index, change = {}) => ({
  id: `guante-ficticio-${index}`, brandId: 'ansell', model: `FIC-10${index}`, name: `Guante ficticio ${index} de las pruebas`, categoryIds: ['manos'], status: 'approved',
  description: 'Guante ficticio que solo existe en las pruebas.', saleUnit: 'par',
  characteristics: ['Dato ficticio A', 'Dato ficticio B', 'Dato ficticio C'],
  source: { url: 'https://example.invalid/test', checkedOn: '2026-11-18' },
  approval: { by: 'Revisor de prueba', on: '2026-11-18', supplyConfirmed: true },
  ...change,
});
// La foto de una ficha aprobada viene del sitio de su fabricante (photoSourceErrors): las fichas ficticias son de
// Ansell y su foto viene de una página inventada en el servidor de su sitio en el registro.
const ANSELL_SITE = JSON.parse(registryText).sources.find(source => source.entity_id === 'ansell').resources.find(resource => resource.type === 'web').url;
const PHOTO_PAGE = new URL('/pagina-ficticia-de-la-foto', ANSELL_SITE).href;
const fileImage = file => ({ file, alt: 'Foto del guante ficticio', sourceUrl: PHOTO_PAGE, usageConfirmed: true });
const urlImage = { url: 'https://example.invalid/foto.jpg', width: 1600, height: 1200, alt: 'Foto del guante ficticio', sourceUrl: PHOTO_PAGE, usageConfirmed: true };
/** El catálogo del repositorio vaciado, con «manos» aprobada y las fichas dadas. */
function catalogOf(...products) {
  const copy = emptiedCatalog(catalog);
  copy.categories.find(category => category.id === 'manos').status = 'approved';
  copy.products = products;
  return copy;
}

/**
 * Corre el validador sobre una carpeta temporal con ese catálogo y esas fotos (nombre → contenido) y, si se dan, ese
 * registro y esa lista de marcas en lugar de los del repositorio; las demás opciones pasan al validador.
 */
async function validate(catalogData, photos = {}, { registry, brands, ...options } = {}) {
  const files = {
    [DATA_FILES.catalog]: JSON.stringify(catalogData), [DATA_FILES.registry]: registry === undefined ? registryText : JSON.stringify(registry),
    [DATA_FILES.brands]: brands === undefined ? brandsText : JSON.stringify(brands), [DATA_FILES.examples]: examplesText,
  };
  for (const [name, content] of Object.entries(photos)) files[`src/assets/productos/${name}`] = content;
  const root = await makeTree(files);
  try {
    return await validateProject(root, options);
  } finally {
    await removeTree(root);
  }
}

test('el resumen de fotos se lee como siempre sin fichas aprobadas, o con todas con foto', () => {
  const line = 'Fotos de producto: 0 archivos en src/assets/productos/ y 0 por dirección, todas de fichas aprobadas.';
  assert.deepEqual(photoSummary(catalogOf()), [line]);
  // Los borradores no cuentan, con foto o sin ella.
  assert.deepEqual(photoSummary(catalogOf(product(1, { status: 'draft' }), product(2, { status: 'in_review', image: fileImage('casco-de-prueba.png') }))), [line]);
  // Tampoco su foto por dirección.
  assert.deepEqual(photoSummary(catalogOf(product(1, { status: 'draft', image: urlImage }), product(2, { status: 'in_review', image: urlImage }), product(3, { image: fileImage('guante-de-prueba.jpg') }))),
    ['Fotos de producto: 1 archivo en src/assets/productos/ y 0 por dirección, todas de fichas aprobadas.']);
  assert.deepEqual(photoSummary(catalogOf(product(1, { image: fileImage('guante-de-prueba.jpg') }))), ['Fotos de producto: 1 archivo en src/assets/productos/ y 0 por dirección, todas de fichas aprobadas.']);
  assert.deepEqual(photoSummary(catalogOf(product(1, { image: fileImage('guante-de-prueba.jpg') }), product(2, { image: fileImage('casco-de-prueba.png') }), product(3, { image: urlImage }))),
    ['Fotos de producto: 2 archivos en src/assets/productos/ y 1 por dirección, todas de fichas aprobadas.']);
});

test('con fichas aprobadas sin foto, el resumen dice cuántas y otra línea dice cuáles, en el orden del catálogo', () => {
  assert.deepEqual(photoSummary(catalogOf(product(1, { image: fileImage('guante-de-prueba.jpg') }), product(2))), [
    'Fotos de producto: 1 archivo en src/assets/productos/ y 0 por dirección, todas de fichas aprobadas; 1 ficha aprobada sin foto.',
    'Sin foto (se muestran con el pictograma de su categoría): guante-ficticio-2.',
  ]);
  assert.deepEqual(photoSummary(catalogOf(product(4), product(1, { image: fileImage('guante-de-prueba.jpg') }), product(2, { image: fileImage('casco-de-prueba.png') }), product(3, { image: urlImage }), product(5, { status: 'draft' }), product(6), product(7), product(8))), [
    'Fotos de producto: 2 archivos en src/assets/productos/ y 1 por dirección, todas de fichas aprobadas; 4 fichas aprobadas sin foto.',
    'Sin foto (se muestran con el pictograma de su categoría): guante-ficticio-4, guante-ficticio-6, guante-ficticio-7, guante-ficticio-8.',
  ]);
  // Ninguna con foto.
  assert.deepEqual(photoSummary(catalogOf(product(1), product(2))), [
    'Fotos de producto: 0 archivos en src/assets/productos/ y 0 por dirección, todas de fichas aprobadas; 2 fichas aprobadas sin foto.',
    'Sin foto (se muestran con el pictograma de su categoría): guante-ficticio-1, guante-ficticio-2.',
  ]);
});

test('con más de diez fichas aprobadas sin foto, el resumen dice cuántas, cuántas de cada marca y las diez primeras', () => {
  // Las marcas en el orden de su lista; una que la lista no tiene va al final, con su identificador.
  const brands = [{ id: 'marca-b', name: 'Marca B' }, { id: 'marca-a', name: 'Marca A' }];
  const bare = (index, brandId) => ({ id: `ficha-${index}`, brandId, status: 'approved' });
  const eleven = Array.from({ length: 11 }, (_, i) => bare(i + 1, i % 2 ? 'marca-b' : 'marca-a'));
  assert.deepEqual(photoSummary({ products: eleven }, brands), [
    'Fotos de producto: 0 archivos en src/assets/productos/ y 0 por dirección, todas de fichas aprobadas; 11 fichas aprobadas sin foto.',
    'Sin foto (se muestran con el pictograma de su categoría): 11 (Marca B 5, Marca A 6). Las primeras: ficha-1, ficha-2, ficha-3, ficha-4, ficha-5, ficha-6, ficha-7, ficha-8, ficha-9, ficha-10 y 1 más. La lista completa: npm run validate:catalog -- --sin-foto',
  ]);
  // Con diez, la línea de siempre.
  assert.deepEqual(photoSummary({ products: eleven.slice(0, 10) }, brands)[1],
    'Sin foto (se muestran con el pictograma de su categoría): ficha-1, ficha-2, ficha-3, ficha-4, ficha-5, ficha-6, ficha-7, ficha-8, ficha-9, ficha-10.');
  // Con 1,400 sin foto, 1,100 archivos y 1,200 direcciones: cada cifra con la coma de los miles.
  const many = [
    ...Array.from({ length: 1000 }, (_, i) => bare(i + 1, 'marca-a')),
    ...Array.from({ length: 399 }, (_, i) => bare(i + 1001, 'marca-b')),
    bare(1400, 'marca-c'),
    ...Array.from({ length: 1100 }, (_, i) => ({ ...bare(i + 2001, 'marca-a'), image: { file: `foto-${i}.jpg` } })),
    ...Array.from({ length: 1200 }, (_, i) => ({ ...bare(i + 4001, 'marca-b'), image: { url: `https://fotos.sitio.mx/${i}.jpg` } })),
    { ...bare(9001, 'marca-a'), status: 'draft' },
  ];
  assert.deepEqual(photoSummary({ products: many }, brands), [
    'Fotos de producto: 1,100 archivos en src/assets/productos/ y 1,200 por dirección, todas de fichas aprobadas; 1,400 fichas aprobadas sin foto.',
    'Sin foto (se muestran con el pictograma de su categoría): 1,400 (Marca B 399, Marca A 1,000, marca-c 1). Las primeras: ficha-1, ficha-2, ficha-3, ficha-4, ficha-5, ficha-6, ficha-7, ficha-8, ficha-9, ficha-10 y 1,390 más. La lista completa: npm run validate:catalog -- --sin-foto',
  ]);
});

test('con --sin-foto el validador escribe, después del resumen, cada ficha aprobada sin foto en su línea', async () => {
  const products = Array.from({ length: 12 }, (_, i) => product(i + 1));
  const plain = await validate(catalogOf(...products, product(13, { image: urlImage })));
  const full = await validate(catalogOf(...products, product(13, { image: urlImage })), {}, { listWithoutPhoto: true });
  assert.deepEqual(plain.errors, []);
  assert.deepEqual(full.lines.slice(0, plain.lines.length), plain.lines);
  assert.deepEqual(full.lines.slice(plain.lines.length), products.map(entry => entry.id));
  assert.ok(plain.lines.includes('Sin foto (se muestran con el pictograma de su categoría): 12 (Ansell 12). Las primeras: guante-ficticio-1, guante-ficticio-2, guante-ficticio-3, guante-ficticio-4, guante-ficticio-5, guante-ficticio-6, guante-ficticio-7, guante-ficticio-8, guante-ficticio-9, guante-ficticio-10 y 2 más. La lista completa: npm run validate:catalog -- --sin-foto'), plain.lines.join('\n'));
});

test('con los datos del repositorio, el resumen nombra las diez primeras fichas aprobadas sin foto, y --sin-foto las escribe todas', async () => {
  // Lo esperado sale de los datos, contado aquí: las fichas aprobadas sin image, en el orden del catálogo.
  const withoutPhoto = catalog.products.filter(entry => entry.status === 'approved' && !('image' in entry)).map(entry => entry.id);
  const run = async (...args) => (await promisify(execFile)(process.execPath, [join(ROOT, 'scripts', 'validate-catalog.mjs'), ...args])).stdout.trimEnd().split('\n');
  const [plain, full] = await Promise.all([run(), run('--sin-foto')]);
  assert.deepEqual(full.slice(0, plain.length), plain);
  assert.deepEqual(full.slice(plain.length), withoutPhoto);
  const line = plain.find(entry => entry.startsWith('Sin foto'));
  if (withoutPhoto.length > 10) {
    assert.ok(line.includes(`. Las primeras: ${withoutPhoto.slice(0, 10).join(', ')} y ${(withoutPhoto.length - 10).toLocaleString('es-MX')} más. La lista completa: npm run validate:catalog -- --sin-foto`), line);
  } else if (withoutPhoto.length) assert.equal(line, `Sin foto (se muestran con el pictograma de su categoría): ${withoutPhoto.join(', ')}.`);
});

test('las cifras del resumen llevan la coma de los miles', async () => {
  const products = Array.from({ length: 1000 }, (_, i) => product(i + 1));
  const { errors, lines } = await validate(catalogOf(...products));
  assert.deepEqual(errors, []);
  assert.ok(lines.includes('Catálogo: 1,000 productos / 1,000 aprobados / 0 retirados con página informativa.'), lines.join('\n'));
  assert.ok(lines.includes('Fotos de producto: 0 archivos en src/assets/productos/ y 0 por dirección, todas de fichas aprobadas; 1,000 fichas aprobadas sin foto.'), lines.join('\n'));
});

test('el validador acepta fichas aprobadas sin foto y lo dice en el resumen, sin error', async () => {
  const { errors, lines } = await validate(catalogOf(product(1), product(2, { image: fileImage('guante-de-prueba.png') }), product(3, { image: urlImage })), { 'guante-de-prueba.png': png(800, 600) });
  assert.deepEqual(errors, []);
  assert.deepEqual(lines.slice(1, 4), [
    'Catálogo: 3 productos / 3 aprobados / 0 retirados con página informativa.',
    'Fotos de producto: 1 archivo en src/assets/productos/ y 1 por dirección, todas de fichas aprobadas; 1 ficha aprobada sin foto.',
    'Sin foto (se muestran con el pictograma de su categoría): guante-ficticio-1.',
  ]);
  assert.equal(lines.at(-1), 'Validación estructural correcta; no acredita disponibilidad ni vuelve a consultar las fuentes.');
});

test('el validador revisa la carpeta de fotos: un archivo suelto o la foto de un borrador detienen la validación', async () => {
  // La compilación copia todo lo que hay en la carpeta: esta revisión es la que lo impide antes de compilar.
  const approved = product(1, { image: fileImage('guante-de-prueba.png') });
  const photo = { 'guante-de-prueba.png': png(800, 600) };
  assert.deepEqual((await validate(catalogOf(approved), photo)).errors, []);
  assert.deepEqual((await validate(catalogOf(approved), { ...photo, 'suelta.png': png(800, 600) })).errors,
    ['src/assets/productos/suelta.png: ninguna ficha aprobada usa este archivo; quita el archivo o aprueba su ficha.']);
  const draft = product(2, { status: 'draft', image: fileImage('casco-de-prueba.png') });
  const result = await validate(catalogOf(approved, draft), { ...photo, 'casco-de-prueba.png': png(800, 600) });
  assert.deepEqual(result.errors, ['src/assets/productos/casco-de-prueba.png: es la foto de products[1] (draft), que no está aprobada; quita el archivo o aprueba su ficha.']);
  assert.deepEqual(result.lines, []);
  // Y la falta del archivo de una ficha aprobada.
  assert.deepEqual((await validate(catalogOf(approved))).errors,
    ['products[0].image.file: «guante-de-prueba.png» no está en src/assets/productos/; agrega la foto con ese nombre exacto (también las mayúsculas y minúsculas) o corrige el nombre.']);
});

test('una foto aprobada sin el uso confirmado detiene la validación con el mensaje que dice qué hacer', async () => {
  const { errors } = await validate(catalogOf(product(1), product(2, { image: { ...urlImage, usageConfirmed: false } })));
  assert.deepEqual(errors, ['products[1].image.usageConfirmed: el uso de la foto no está confirmado. Confírmalo y escribe true, o quita image de la ficha: un producto aprobado se publica sin foto, con el pictograma de su categoría.']);
});

test('el resumen de las marcas dice cuántas tienen algún enlace, cuántas un catálogo y cuántas en PDF', async () => {
  const PDF = 'Catálogo del fabricante (PDF)';
  const ONLINE = 'Catálogo en línea del fabricante';
  const SITE = 'Sitio del fabricante';
  const brand = (...labels) => ({ manufacturerLinks: labels.map(label => ({ label, url: 'https://example.invalid/' })) });
  assert.equal(brandSummary([brand(), brand(SITE), brand(ONLINE), brand(PDF, SITE), brand(PDF, ONLINE, SITE)]),
    'Marcas públicas: 5 / 4 con algún enlace del fabricante / 3 con catálogo del fabricante (2 en PDF).');
  // Desde 1,000, cada cuenta con la coma de los miles: 1,000 con PDF, 100 solo con su sitio y 100 sin enlaces.
  const many = [...Array.from({ length: 1000 }, () => brand(PDF)), ...Array.from({ length: 100 }, () => brand(SITE)), ...Array.from({ length: 100 }, () => brand())];
  assert.equal(brandSummary(many), 'Marcas públicas: 1,200 / 1,100 con algún enlace del fabricante / 1,000 con catálogo del fabricante (1,000 en PDF).');
  // Con los datos del repositorio, la línea contada a mano desde la tabla de enlaces acordada.
  const { lines } = await validate(catalogOf());
  assert.ok(lines.includes('Marcas públicas: 17 / 15 con algún enlace del fabricante / 15 con catálogo del fabricante (7 en PDF).'), lines.join('\n'));
});

test('la foto de una ficha aprobada viene de un sitio de su fabricante en el registro; si no, el mensaje dice de dónde viene y qué hacer', async () => {
  const foreign = { ...urlImage, sourceUrl: 'https://example.invalid/origen' };
  const { errors } = await validate(catalogOf(product(1, { image: urlImage }), product(2, { image: foreign })));
  assert.deepEqual(errors, ['products[1] (guante-ficticio-2).image.sourceUrl: la foto viene de example.invalid, pero el sitio de Ansell en el registro es ansell.com. La ficha muestra bajo la foto un crédito que enlaza esa página: escribe la página del sitio del fabricante de donde viene la foto, o agrega ese sitio a la marca en el registro de investigación, con su verificación.']);
  // Un borrador o una ficha en revisión no publican la foto: no se revisa.
  assert.deepEqual((await validate(catalogOf(product(1), product(2, { status: 'draft', image: foreign }), product(3, { status: 'in_review', image: foreign })))).errors, []);
  // Con o sin «www.», y sin distinguir mayúsculas en el servidor.
  for (const sourceUrl of ['https://ansell.com/mx/es/pagina-ficticia', 'https://WWW.Ansell.com/pagina-ficticia']) {
    assert.deepEqual((await validate(catalogOf(product(1, { image: { ...urlImage, sourceUrl } })))).errors, [], sourceUrl);
  }
});

test('el servidor de la foto debe ser el de un recurso de la marca verificado como accesible y de un tipo no bloqueado', () => {
  const registry = { sources: [
    { entity_id: 'marca-a', name: 'Marca A', entity_type: 'brand', resources: [
      { type: 'web', url: 'https://www.marca-a.example/', verification: 'accesible (2026-11-23)' },
      { type: 'landing', url: 'https://catalogo.marca-a.example/', verification: 'accesible (2026-11-23)' },
      { type: 'unverified_current', url: 'https://nuevo.marca-a.example/', verification: 'accesible (2026-11-23)' },
      { type: 'pdf', url: 'https://archivos.marca-a.example/catalogo.pdf', verification: 'sin comprobar' },
    ] },
    { entity_id: 'marca-b', name: 'Marca B', entity_type: 'brand', resources: [
      { type: 'web', url: 'https://marca-b.example/', verification: 'sin comprobar' },
    ] },
  ] };
  const photo = (brandId, sourceUrl, status = 'approved') => ({ id: `ficha-${brandId}`, brandId, status, image: { url: 'https://example.invalid/f.jpg', width: 800, height: 600, alt: 'Foto', sourceUrl, usageConfirmed: true } });
  const errorsOf = (...products) => photoSourceErrors({ products }, registry);
  assert.deepEqual(errorsOf(photo('marca-a', 'https://marca-a.example/producto/1'), photo('marca-a', 'https://catalogo.marca-a.example/x')), []);
  // Un tipo bloqueado o un recurso sin comprobar no respaldan la foto; otro subdominio tampoco.
  for (const sourceUrl of ['https://nuevo.marca-a.example/x', 'https://archivos.marca-a.example/foto', 'https://tienda.marca-a.example/x']) {
    const host = new URL(sourceUrl).hostname;
    assert.deepEqual(errorsOf(photo('marca-a', sourceUrl)), [`products[0] (ficha-marca-a).image.sourceUrl: la foto viene de ${host}, pero los sitios de Marca A en el registro son marca-a.example y catalogo.marca-a.example. La ficha muestra bajo la foto un crédito que enlaza esa página: escribe la página del sitio del fabricante de donde viene la foto, o agrega ese sitio a la marca en el registro de investigación, con su verificación.`], sourceUrl);
  }
  assert.deepEqual(errorsOf(photo('marca-b', 'https://marca-b.example/x')), ['products[0] (ficha-marca-b).image.sourceUrl: la foto viene de marca-b.example, pero Marca B no tiene en el registro ningún sitio verificado como accesible. La ficha muestra bajo la foto un crédito que enlaza esa página: escribe la página del sitio del fabricante de donde viene la foto, o agrega ese sitio a la marca en el registro de investigación, con su verificación.']);
  // Solo las fichas aprobadas; un retirado no muestra su foto.
  assert.deepEqual(errorsOf(photo('marca-b', 'https://marca-b.example/x', 'draft'), photo('marca-b', 'https://marca-b.example/x', 'retired')), []);
  // La foto que viene de la página de una tienda (`via`) no se compara con los sitios de la marca: el crédito dice de
  // dónde viene. Una página del registro que no se publica sigue sin poder ser la del crédito.
  const viaStore = (brandId, sourceUrl) => { const product = photo(brandId, sourceUrl); product.image.via = 'Tienda sintética'; return product; };
  assert.deepEqual(errorsOf(viaStore('marca-a', 'https://tienda-sintetica.example/p/1'), viaStore('marca-b', 'https://tienda-sintetica.example/p/2')), []);
  assert.match(errorsOf(viaStore('marca-a', 'https://nuevo.marca-a.example/'))[0] ?? '', /está en el registro de investigación como «unverified_current/);
});

// --- Marcas retiradas del portal --------------------------------------------------------------------------------------
// Una copia del registro del repositorio en la que una marca que sigue en el portal (JYRSA) lleva la marca de retiro.
const PORTAL = { status: 'retirada', on: '2026-11-23', reason: 'Decisión sintética de prueba.' };
const withPortal = (id, portal = PORTAL) => {
  const registry = JSON.parse(registryText);
  registry.sources.find(source => source.entity_id === id).portal = portal;
  return registry;
};
const brandsWithout = id => JSON.parse(brandsText).filter(brand => brand.id !== id);

test('el validador revisa la marca de retiro del registro y dice en qué entidad y en qué campo está el problema', async () => {
  assert.deepEqual((await validate(catalogOf(), {}, { registry: withPortal('jyrsa'), brands: brandsWithout('jyrsa') })).errors, []);
  assert.deepEqual((await validate(catalogOf(), {}, { registry: withPortal('jyrsa', { ...PORTAL, on: '2026-11-31' }), brands: brandsWithout('jyrsa') })).errors,
    ['Registro de investigación: jyrsa.portal.on: «2026-11-31» no es una fecha real; escribe el día en que la marca salió del portal como AAAA-MM-DD, por ejemplo 2026-11-23.']);
  assert.deepEqual((await validate(catalogOf(), {}, { registry: withPortal('jyrsa', null), brands: brandsWithout('jyrsa') })).errors, [
    'Registro de investigación: jyrsa.portal: debe ser un objeto con status, on y reason, como {"status": "retirada", "on": "2026-11-23", "reason": "…"}; si la marca vuelve al portal, quita la clave portal.',
    'Marcas: registro: jyrsa falta en brands.json.',
  ]);
});

test('una marca retirada que sigue en brands.json, o un producto suyo, detienen la validación con el mensaje que dice qué hacer', async () => {
  assert.deepEqual((await validate(catalogOf(), {}, { registry: withPortal('jyrsa') })).errors,
    ['Marcas: jyrsa: en el registro está retirada del portal (2026-11-23); quítala de brands.json o, si vuelve al portal, quita la clave portal de su entidad en el registro.']);
  const ofWithdrawn = status => product(1, { brandId: 'jyrsa', status });
  for (const status of ['draft', 'approved']) {
    assert.deepEqual((await validate(catalogOf(ofWithdrawn(status)), {}, { registry: withPortal('jyrsa'), brands: brandsWithout('jyrsa') })).errors,
      ['products[0]: la marca jyrsa está retirada del portal; un producto suyo no se carga.'], status);
  }
});

test('la línea del registro dice cuántas entidades salieron del portal, solo si hay alguna', async () => {
  const entity = (id, portal) => ({ entity_id: id, resources: [{}, {}], ...(portal && { portal }) });
  assert.equal(registrySummary({ sources: [entity('a'), entity('b')] }), 'Registro: 2 entidades / 4 referencias.');
  assert.equal(registrySummary({ sources: [entity('a', PORTAL), entity('b')] }), 'Registro: 2 entidades (1 retirada del portal) / 4 referencias.');
  assert.equal(registrySummary({ sources: [entity('a', PORTAL), entity('b', PORTAL), entity('c', PORTAL), entity('d', PORTAL), entity('e')] }),
    'Registro: 5 entidades (4 retiradas del portal) / 10 referencias.');
  // Con el registro del repositorio y una marca retirada, en la salida del validador.
  const { lines } = await validate(catalogOf(), {}, { registry: withPortal('jyrsa'), brands: brandsWithout('jyrsa') });
  const registry = JSON.parse(registryText);
  const withdrawn = registry.sources.filter(source => source.portal !== undefined).length + 1;
  const references = registry.sources.reduce((count, source) => count + source.resources.length, 0);
  assert.equal(lines[0], `Registro: ${registry.sources.length} entidades (${withdrawn} ${withdrawn === 1 ? 'retirada' : 'retiradas'} del portal) / ${references} referencias.`);
});

// La página de la foto no es una página del registro que no se publica, y el sitio de una marca no es el visor ni la
// plataforma de otro donde está su catálogo.
const REGISTRY = JSON.parse(registryText);
/** Lo que el mensaje cita de un recurso del registro: su tipo y su verificación, cortada a 80 caracteres con «…». */
const cited = resource => `${resource.type}: ${[...resource.verification].length > 80 ? `${[...resource.verification].slice(0, 80).join('')}…` : resource.verification}`;
const withPhotoFrom = (brandId, sourceUrl) => ({ id: `ficha-${brandId}`, brandId, status: 'approved', image: { ...urlImage, sourceUrl } });

test('la foto de una ficha aprobada no puede venir de una página del registro que no se publica, escrita como sea', async () => {
  const mcr = REGISTRY.sources.find(source => source.entity_id === 'mcr-safety');
  // La lista de guías («no enlazar»), la página vieja (deprecated, 404) y la política de contenido (sin «accesible»).
  const hidden = mcr.resources.filter(resource => /guias-de-recursos\/$|catalogos\.php$|compartir-contenido\/$/.test(resource.url));
  assert.equal(hidden.length, 3);
  for (const resource of hidden) {
    for (const sourceUrl of [resource.url, resource.url.replace(/\/$/, ''), `${resource.url}#foto`, resource.url.replace('https://www.', 'https://')]) {
      assert.deepEqual(photoSourceErrors({ products: [withPhotoFrom('mcr-safety', sourceUrl)] }, REGISTRY), [
        `products[0] (ficha-mcr-safety).image.sourceUrl: esa página está en el registro de investigación como «${cited(resource)}» y no se publica, así que no puede ser la página de una foto: la ficha la enlazaría en el crédito. Escribe la página del producto en el sitio del fabricante de donde viene la foto.`,
      ], sourceUrl);
    }
  }
  // El mensaje del ejemplo, con la lista de guías.
  const guides = hidden.find(resource => /guias-de-recursos/.test(resource.url));
  assert.match(photoSourceErrors({ products: [withPhotoFrom('mcr-safety', guides.url)] }, REGISTRY)[0], /como «landing: no enlazar: la lista de 13 guías/);
  // En el validador completo.
  assert.deepEqual((await validate(catalogOf(product(1, { brandId: 'mcr-safety', image: { ...urlImage, sourceUrl: guides.url } })))).errors,
    [`products[0] (guante-ficticio-1).image.sourceUrl: esa página está en el registro de investigación como «${cited(guides)}» y no se publica, así que no puede ser la página de una foto: la ficha la enlazaría en el crédito. Escribe la página del producto en el sitio del fabricante de donde viene la foto.`]);
  // Una página del sitio de MCR que no está en el registro, o que está debajo de la lista de guías, sí.
  for (const sourceUrl of ['https://www.mcrsafety.com.mx/productos/guante-ficticio/', `${guides.url}guia-ficticia/`]) {
    assert.deepEqual(photoSourceErrors({ products: [withPhotoFrom('mcr-safety', sourceUrl)] }, REGISTRY), [], sourceUrl);
  }
});

test('con los datos reales, la foto de UVEX Classic viene de una página del registro que se publica, y pasa', () => {
  const uvex = catalog.products.find(entry => entry.id === 'uvex-classic-s360');
  const resource = REGISTRY.sources.flatMap(source => source.resources).find(entry => entry.url === uvex.image.sourceUrl);
  assert.equal(resource.type, 'product_page');
  assert.match(resource.verification, /^accesible/);
  assert.deepEqual(photoSourceErrors(catalog, REGISTRY), []);
});

test('el visor de Google Drive donde está el catálogo de MR Seguridad no es el sitio de MR Seguridad', () => {
  const mr = REGISTRY.sources.find(source => source.entity_id === 'mr-seguridad');
  assert.ok(mr.resources.some(resource => resource.type === 'pdf_viewer' && new URL(resource.url).hostname === 'drive.google.com'));
  assert.deepEqual(photoSourceErrors({ products: [withPhotoFrom('mr-seguridad', 'https://drive.google.com/file/d/archivo-ficticio/view')] }, REGISTRY), [
    'products[0] (ficha-mr-seguridad).image.sourceUrl: la foto viene de drive.google.com, pero el sitio de MR Seguridad en el registro es mrseguridad.com. La ficha muestra bajo la foto un crédito que enlaza esa página: escribe la página del sitio del fabricante de donde viene la foto, o agrega ese sitio a la marca en el registro de investigación, con su verificación.',
  ]);
  // Sus dos fotos escritas a mano (catalog.json) vienen de mrseguridad.com y pasan; las de las fichas importadas también.
  const handWritten = handCatalog.products.filter(entry => entry.brandId === 'mr-seguridad' && entry.image);
  assert.equal(handWritten.length, 2);
  const real = catalog.products.filter(entry => entry.brandId === 'mr-seguridad' && entry.image);
  for (const entry of real) assert.equal(new URL(entry.image.sourceUrl).hostname, 'mrseguridad.com');
  assert.deepEqual(photoSourceErrors({ products: real }, REGISTRY), []);
  // Una plataforma de catálogos tampoco es el sitio de la marca (registro sintético).
  const registry = { sources: [{ entity_id: 'marca-a', name: 'Marca A', entity_type: 'brand', resources: [
    { type: 'web', url: 'https://www.marca-a.example/', verification: 'accesible (2026-11-23)' },
    { type: 'catalog_platform', url: 'https://plataforma.example/catalogos/marca-a', verification: 'accesible (2026-11-23)' },
  ] }] };
  assert.match(photoSourceErrors({ products: [withPhotoFrom('marca-a', 'https://plataforma.example/catalogos/marca-a/foto')] }, registry)[0], /la foto viene de plataforma\.example, pero el sitio de Marca A en el registro es marca-a\.example\./);
});

test('el validador rechaza una dirección con un segmento «..» en la ruta y la página de una foto con un servidor que el navegador lee como otro, con el mensaje entero', async () => {
  const dots = product(1, { image: urlImage, documents: [{ label: 'Ficha técnica', url: 'https://www.ansell.com/mx/es/x/../ficha.pdf' }] });
  const letter = product(2, { image: { ...urlImage, sourceUrl: 'https://www.\u{1D41A}nsell.com/mx/es/ficha' } });
  assert.deepEqual((await validate(catalogOf(dots, letter))).errors, [
    'products[0].documents[0].url: la dirección lleva el segmento «..» en la ruta, después de «…/www.ansell.com/mx/es/x», y el navegador lo resuelve y abre otra dirección; escribe la dirección completa de la página o del documento del fabricante.',
    'products[1].image.sourceUrl: el servidor «www.\u{1D41A}nsell.com» lleva «\u{1D41A}» (U+1D41A), que el navegador lee como «a»; escribe la página de donde viene la foto.',
  ]);
});

test('la página de una foto que el registro tiene como recurso que no se publica de otra entidad tampoco se publica', () => {
  // Registro sintético: la página está en el servidor de Marca A, pero el registro la anota en Marca B, sin publicarse.
  const registry = { sources: [
    { entity_id: 'marca-a', name: 'Marca A', entity_type: 'brand', resources: [{ type: 'web', url: 'https://www.marca-a.example/', verification: 'accesible (2026-11-23)' }] },
    { entity_id: 'marca-b', name: 'Marca B', entity_type: 'brand', resources: [{ type: 'landing', url: 'https://www.marca-a.example/recursos-compartidos/', verification: 'no enlazar: página sintética' }] },
  ] };
  for (const sourceUrl of ['https://www.marca-a.example/recursos-compartidos/', 'https://marca-a.example/recursos-compartidos']) {
    assert.deepEqual(photoSourceErrors({ products: [withPhotoFrom('marca-a', sourceUrl)] }, registry), [
      'products[0] (ficha-marca-a).image.sourceUrl: esa página está en el registro de investigación como «landing: no enlazar: página sintética» y no se publica, así que no puede ser la página de una foto: la ficha la enlazaría en el crédito. Escribe la página del producto en el sitio del fabricante de donde viene la foto.',
    ], sourceUrl);
  }
  // Otra página del mismo servidor pasa.
  assert.deepEqual(photoSourceErrors({ products: [withPhotoFrom('marca-a', 'https://www.marca-a.example/producto/1')] }, registry), []);
});

// --- Archivos del importador (src/data/importado/): el validador revisa el catálogo unido, como lo ve la compilación ---
const SOURCE = { url: 'https://example.invalid/importado', checkedOn: '2026-11-23' };
const APPROVAL = { by: 'Revisor de prueba', on: '2026-11-23', supplyConfirmed: true };
/** Una ficha importada sintética de Ansell, aprobada, con un texto como el de una escrita a mano. */
const imported = (index, change = {}) => ({
  id: `ansell-importado-${index}`, brandId: 'ansell', model: `IMP-${index}`, name: `Guante importado ${index} de las pruebas`, categoryIds: ['manos'], status: 'approved',
  description: 'Guante importado que solo existe en las pruebas.', characteristics: ['Dato importado A', 'Dato importado B', 'Dato importado C'], saleUnit: 'par',
  source: SOURCE, approval: APPROVAL, ...change,
});
const importedFile = (brandId, products) => JSON.stringify({ schemaVersion: 1, brandId, products });
/** El manifiesto de un archivo importado con estas fichas, escrito por la función del importador (`importedManifest`). */
const manifestOf = importedManifest;
/** Corre el validador con el catálogo dado y estos archivos en src/data/importado/ (nombre → contenido). */
async function validateImported(files, catalogData = catalogOf(product(1))) {
  const tree = {
    [DATA_FILES.catalog]: JSON.stringify(catalogData), [DATA_FILES.registry]: registryText, [DATA_FILES.brands]: brandsText, [DATA_FILES.examples]: examplesText,
  };
  for (const [name, content] of Object.entries(files)) if (content !== null) tree[`src/data/importado/${name}`] = content;
  // Un archivo de fichas sin su manifiesto lleva el que escribiría el importador: el validador compara cada archivo con
  // el suyo, y estas pruebas no son de eso (las que sí, dan su manifiesto, o null para no escribirlo).
  for (const [name, content] of Object.entries(files)) {
    const manifestName = name.replace(/\.json$/, '.manifiesto.json');
    if (!name.endsWith('.json') || name.endsWith('.manifiesto.json') || manifestName in files) continue;
    let data;
    try { data = JSON.parse(content); } catch { continue; }
    if (Array.isArray(data?.products)) tree[`src/data/importado/${manifestName}`] = manifestOf(name.slice(0, -'.json'.length), data.products);
  }
  const root = await makeTree(tree);
  try {
    return await validateProject(root);
  } finally {
    await removeTree(root);
  }
}
const catalogLine = lines => lines.find(line => line.startsWith('Catálogo:'));

test('con archivos importados válidos, el resumen dice cuántas fichas son escritas a mano y cuántas importadas, de cuántos archivos', async () => {
  const result = await validateImported({ 'ansell.json': importedFile('ansell', [imported(1), imported(2, { status: 'draft' })]), 'LEEME.md': '# Nota\n', 'notas.txt': 'no se lee' });
  assert.deepEqual(result.errors, []);
  assert.equal(catalogLine(result.lines), 'Catálogo: 3 productos (1 escrito a mano y 2 importados de 1 archivo) / 2 aprobados / 0 retirados con página informativa.');
  // Dos archivos (uno vacío también cuenta).
  const two = await validateImported({ 'ansell.json': importedFile('ansell', [imported(1)]), '3m.json': importedFile('3m', []) }, catalogOf(product(1), product(2)));
  assert.deepEqual(two.errors, []);
  assert.equal(catalogLine(two.lines), 'Catálogo: 3 productos (2 escritos a mano y 1 importado de 2 archivos) / 3 aprobados / 0 retirados con página informativa.');
  // Sin archivos .json (la carpeta con su nota, o sin carpeta), la línea es la de siempre.
  for (const files of [{}, { 'LEEME.md': '# Nota\n' }]) {
    const plain = await validateImported(files);
    assert.deepEqual(plain.errors, []);
    assert.equal(catalogLine(plain.lines), 'Catálogo: 1 productos / 1 aprobados / 0 retirados con página informativa.');
  }
});

test('lo que impide unir un archivo importado se dice primero, y las demás revisiones siguen sobre lo que sí se unió', async () => {
  const result = await validateImported({
    'ansell.json': importedFile('ansell', [imported(1), imported(2, { id: 'guante-ficticio-1' })]),
    // Una ficha que sí se une y rompe una regla: la revisa validateCatalog, con su etiqueta.
    'otro.json': importedFile('ansell', [imported(3)]),
  }, catalogOf(product(1, { status: 'approved', description: undefined })));
  assert.deepEqual(result.errors, [
    'importado/ansell.json: products[1] (guante-ficticio-1): ese id ya existe en catalog.json; un producto escrito a mano no se importa.',
    'importado/otro.json: el brandId del archivo es "ansell"; el nombre de un archivo importado es su brandId (importado/ansell.json).',
    'products[0]: falta descripción o unidad de venta.',
  ]);
});

test('un archivo importado que no es JSON válido y una subcarpeta son errores que los nombran; otro archivo no se lee', async () => {
  const result = await validateImported({
    'ansell.json': '{ "schemaVersion": 1, ',
    'sub/3m.json': importedFile('3m', []),
    '.oculto.json': importedFile('3m', []),
    'ansell.json.bak': 'no se lee',
    // El manifiesto del importador no es un archivo de fichas: no se lee (aunque no fuera JSON).
    'ansell.manifiesto.json': 'no es un archivo de fichas',
  });
  assert.deepEqual(result.errors, [
    'importado/.oculto.json: el nombre empieza con un punto y la compilación no lee ese archivo; el nombre de un archivo importado es su brandId.',
    'importado/ansell.json: no es JSON válido; genera el archivo otra vez con el importador.',
    'importado/sub: es una carpeta; los archivos importados van directamente en importado/ (la compilación no lee las subcarpetas).',
  ]);
});

test('una ficha importada que rompe una regla se nombra con su archivo y su posición en él, en cada revisión', async () => {
  const result = await validateImported({
    'ansell.json': importedFile('ansell', [
      imported(1),
      imported(2, { model: '' }),
      imported(3, { description: 'Pide informes al 55 1234 5678.' }),
      imported(4, { image: { file: 'guante-importado-que-no-existe.jpg', alt: 'Guante importado de prueba', sourceUrl: 'https://example.invalid/foto', usageConfirmed: true } }),
    ]),
  });
  assert.deepEqual(result.errors, [
    'importado/ansell.json: products[1].model: está vacío; escríbelo o quítalo.',
    'importado/ansell.json: products[2].description (ansell-importado-3): R-RULE-24, número con forma de teléfono: «55 1234 5678». Un número así va en model o en el manufacturerCode de su variante, no en el texto; escríbelo de otra forma.',
    'importado/ansell.json: falta 1 foto de sus fichas en src/assets/productos/ («guante-importado-que-no-existe.jpg»). Una importación que se cortó mientras escribía las fotos deja la marca así: vuelve a correr su importación (node scripts/importar-catalogo.mjs ansell <carpeta>) y escribe las que faltan; no las agregues a mano.',
    result.errors.at(-1),
  ]);
  assert.match(result.errors.at(-1), /^importado\/ansell\.json: products\[3\] \(ansell-importado-4\)\.image\.sourceUrl: la foto viene de example\.invalid, pero /);
});

test('las fotos que faltan de las fichas de un archivo importado se dicen en una línea por archivo, que pide correr otra vez su importación; las de una ficha escrita a mano, una por ficha', async () => {
  const photo = file => ({ image: { file, alt: 'Guante importado de prueba', sourceUrl: 'https://example.invalid/foto', usageConfirmed: true } });
  const result = await validateImported({
    'ansell.json': importedFile('ansell', [1, 2, 3, 4, 5].map(index => imported(index, photo(`ansell-importado-${index}.webp`)))),
    '3m.json': importedFile('3m', [imported(6, { id: 'tres-m-importado-6', brandId: '3m', ...photo('tres-m-importado-6.webp') })]),
  }, catalogOf(product(1, photo('guante-ficticio-1.jpg'))));
  assert.deepEqual(result.errors.filter(line => line.includes('src/assets/productos/')), [
    'products[0].image.file: «guante-ficticio-1.jpg» no está en src/assets/productos/; agrega la foto con ese nombre exacto (también las mayúsculas y minúsculas) o corrige el nombre.',
    // Los archivos importados van en el orden de sus nombres, como los une el catálogo.
    'importado/3m.json: falta 1 foto de sus fichas en src/assets/productos/ («tres-m-importado-6.webp»). Una importación que se cortó mientras escribía las fotos deja la marca así: vuelve a correr su importación (node scripts/importar-catalogo.mjs 3m <carpeta>) y escribe las que faltan; no las agregues a mano.',
    'importado/ansell.json: faltan 5 fotos de sus fichas en src/assets/productos/ («ansell-importado-1.webp», «ansell-importado-2.webp», «ansell-importado-3.webp» y 2 más). Una importación que se cortó mientras escribía las fotos deja la marca así: vuelve a correr su importación (node scripts/importar-catalogo.mjs ansell <carpeta>) y escribe las que faltan; no las agregues a mano.',
  ]);
});

test('el validador compara cada archivo importado con su manifiesto: una ficha que no está en él, o que cambió, lo detiene con el mensaje y la salida del importador', async () => {
  const one = imported(1);
  const two = imported(2);
  const way = 'Para seguir, quita esa edición o esa ficha de src/data/importado/ansell.json (o borra src/data/importado/ansell.json y src/data/importado/ansell.manifiesto.json) y vuelve a correr la orden: una ficha importada no se corrige a mano, se corrige en el módulo de la marca (docs/importar-un-catalogo.md).';
  const added = 'El archivo se editó a mano: la ficha ansell-importado-2 de src/data/importado/ansell.json no la escribió el importador (no está en src/data/importado/ansell.manifiesto.json).';
  // Como lo escribió el importador: pasa.
  const same = await validateImported({ 'ansell.json': importedFile('ansell', [one, two]), 'ansell.manifiesto.json': manifestOf('ansell', [one, two]) });
  assert.deepEqual(same.errors, []);
  // Una ficha que el manifiesto no tiene.
  const extra = await validateImported({ 'ansell.json': importedFile('ansell', [one, two]), 'ansell.manifiesto.json': manifestOf('ansell', [one]) });
  assert.deepEqual(extra.errors, [added, way]);
  // Una ficha que cambió después: un nombre corregido a mano, válido para las demás revisiones.
  const changed = await validateImported({ 'ansell.json': importedFile('ansell', [one, { ...two, name: 'Guante importado 2 corregido a mano' }]), 'ansell.manifiesto.json': manifestOf('ansell', [one, two]) });
  assert.deepEqual(changed.errors, ['El archivo se editó a mano: la ficha ansell-importado-2 de src/data/importado/ansell.json cambió desde que el importador la escribió.', way]);
  // Cada archivo con el suyo: la ficha de otra marca no está en el manifiesto de esta.
  const other = imported(3, { id: 'tres-m-importado-3', brandId: '3m' });
  const crossed = await validateImported({
    'ansell.json': importedFile('ansell', [one]), 'ansell.manifiesto.json': manifestOf('ansell', [one, other]),
    '3m.json': importedFile('3m', [other]), '3m.manifiesto.json': manifestOf('3m', [one]),
  }, catalogOf(product(1)));
  assert.deepEqual(crossed.errors.filter(error => error.startsWith('El archivo') || error.startsWith('Para seguir')), [
    'El archivo se editó a mano: la ficha tres-m-importado-3 de src/data/importado/3m.json no la escribió el importador (no está en src/data/importado/3m.manifiesto.json).',
    'Para seguir, quita esa edición o esa ficha de src/data/importado/3m.json (o borra src/data/importado/3m.json y src/data/importado/3m.manifiesto.json) y vuelve a correr la orden: una ficha importada no se corrige a mano, se corrige en el módulo de la marca (docs/importar-un-catalogo.md).',
  ]);
});

test('un archivo importado sin manifiesto, o con uno que no se puede leer, da una sola línea que nombra el manifiesto y dice cómo escribirlo de nuevo', async () => {
  const products = [imported(1), imported(2), imported(3)];
  const tail = 'sin él no se puede saber si el importador escribió así las fichas del archivo. Para escribirlo de nuevo, borra src/data/importado/ansell.json';
  const rerun = 'y vuelve a correr el importador con la carpeta de lo bajado de la marca (node scripts/importar-catalogo.mjs ansell <carpeta>): escribe los dos.';
  const cases = [
    [null, `Falta el manifiesto src/data/importado/ansell.manifiesto.json del archivo src/data/importado/ansell.json: ${tail} ${rerun}`],
    ['no es JSON', `El manifiesto src/data/importado/ansell.manifiesto.json del archivo src/data/importado/ansell.json no es JSON válido: ${tail} y src/data/importado/ansell.manifiesto.json ${rerun}`],
    ['{"schemaVersion":1,"brandId":"ansell"}', `El manifiesto src/data/importado/ansell.manifiesto.json del archivo src/data/importado/ansell.json no tiene su lista de fichas («records»): ${tail} y src/data/importado/ansell.manifiesto.json ${rerun}`],
    ['null', `El manifiesto src/data/importado/ansell.manifiesto.json del archivo src/data/importado/ansell.json no tiene su lista de fichas («records»): ${tail} y src/data/importado/ansell.manifiesto.json ${rerun}`],
  ];
  for (const [manifest, line] of cases) {
    const result = await validateImported({ 'ansell.json': importedFile('ansell', products), 'ansell.manifiesto.json': manifest });
    assert.deepEqual(result.errors, [line], String(manifest));
  }
  // Un archivo sin fichas tampoco va sin su manifiesto.
  const empty = await validateImported({ 'ansell.json': importedFile('ansell', []), 'ansell.manifiesto.json': null });
  assert.deepEqual(empty.errors, [cases[0][1]]);
  // Solo el archivo cuyo manifiesto falta: el de otra marca, con el suyo, no da nada.
  const other = imported(4, { id: 'tres-m-importado-4', brandId: '3m' });
  const two = await validateImported({ 'ansell.json': importedFile('ansell', products), 'ansell.manifiesto.json': null, '3m.json': importedFile('3m', [other]) });
  assert.deepEqual(two.errors, [cases[0][1]]);
});

test('un documento impreso del registro que trae dirección se revisa como cualquier otra dirección', async () => {
  const registry = JSON.parse(registryText);
  registry.sources.find(source => source.entity_id === 'alto').resources.push({ type: 'printed_document', title: 'Folleto sintético', url: 'http://ejemplo.invalid/folleto.pdf' });
  assert.ok((await validate(catalogOf(), {}, { registry })).errors.includes('Fuente sin HTTPS: alto'));
});
