// La comprobación de las tarjetas del catálogo (R-TARJETA-01) de scripts/check-markup.mjs: cada tarjeta de las páginas
// del catálogo dice lo mismo que su entrada del índice (/catalogo/indice.json), y el índice lleva exactamente los
// productos de las páginas, en su orden. Los productos son sintéticos de prueba. Las tarjetas se escriben aquí como las
// imprime ProductCard.astro, con sus textos y sus mensajes escritos a mano, no con `cardFields`, que es lo que se prueba.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { CHECKS, CATALOG_INDEX_FILE, checkMarkup } from '../scripts/check-markup.mjs';
import { buildCatalogIndex } from '../src/lib/catalog-index.mjs';
import { withMessage } from '../src/lib/contact-core.mjs';
import { contactLinks, messages } from '../src/lib/contact.mjs';
import { photoSizes } from '../src/lib/photo-sizes.mjs';
import { makeTree, readJson, removeTree, ROOT } from './helpers.mjs';

const CARD_CHECKS = CHECKS.filter(check => check.id === 'R-TARJETA-01');
const icons = await readJson('src/assets/icons/icons.json');
const SITE = 'https://sitio.example';

const escape = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const doc = (title, body, canonical) => `<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>${title} · Sercom Active</title>`
  + `${canonical ? `<link rel="canonical" href="${canonical}">` : ''}</head><body><div class="sheet"><main id="contenido">${body}</main></div></body></html>`;
const svg = (name, cls) => `<svg class="icon ${cls}" viewBox="${icons[name].viewBox}" width="${cls === 'icon--18' ? 18 : 20}" height="${cls === 'icon--18' ? 18 : 20}" aria-hidden="true" focusable="false">${icons[name].body}</svg>`;

/** Un producto sintético de prueba, con la forma de una entrada del índice (CardProduct). */
const product = (n, fields = {}) => ({
  id: `producto-sintetico-${n}`, url: `/productos/producto-sintetico-${n}/`, name: `Producto sintético de prueba ${n}`, code: `SP-${n}`,
  brandId: 'marca-alfa', brandName: 'Marca Alfa', categoryIds: ['manos'], categoryNames: ['Protección de manos'],
  variants: [], photo: null, isExample: false, ...fields,
});
const files = n => [`/_astro/foto-${n}.A1_b2.webp`, `/_astro/foto-${n}.A1_c3.webp`];

/** El mensaje de «Cotizar» de un producto, escrito línea por línea (sin la línea «Enlace» si no hay sitio). */
function quoteHref(item, site) {
  const label = item.code ? `${item.brandName} ${item.code} (${item.name})` : `${item.brandName} (${item.name})`;
  const variant = item.variants.length === 1 ? (item.variants[0].code ? `${item.variants[0].label} (${item.variants[0].code})` : item.variants[0].label) : '';
  const lines = [messages.general(), `Producto: ${label}`, `Variante (talla o color): ${variant}`, 'Cantidad y unidad: '];
  if (site) lines.push(`Enlace: ${site}${item.url}`);
  lines.push('Entrega en (ciudad o código postal): ', 'Fecha requerida: ', 'También necesito: ');
  return withMessage(contactLinks.general().whatsapp, lines.join('\n'));
}

/** La tarjeta como la imprime ProductCard.astro en la retícula del catálogo; `change` reemplaza partes para las pruebas. */
function cardHtml(item, site, change = {}) {
  const part = { ...{
    name: item.name, category: item.categoryNames[0], brand: item.brandName, code: item.code,
    sheet: item.url, quote: quoteHref(item, site), pageLink: site ? undefined : item.url, tag: item.isExample ? 'Ejemplo' : undefined,
    plate: item.categoryIds[0] && icons[`cat-${item.categoryIds[0]}`] ? `cat-${item.categoryIds[0]}` : 'package',
  }, ...change };
  let media;
  if (item.photo && 'url' in item.photo) {
    media = `<img class="product__img" src="${item.photo.url}" alt="${escape(item.photo.alt)}" width="${item.photo.width}" height="${item.photo.height}" decoding="async" referrerpolicy="no-referrer" loading="lazy">`;
  } else if (item.photo) {
    const [small, large] = item.photo.files;
    media = `<img src="${change.src ?? large}" srcset="${change.srcset ?? `${small} 320w, ${large} 640w`}" alt="${escape(change.alt ?? item.photo.alt)}" sizes="${change.sizes ?? photoSizes('card', item.photo.width / item.photo.height)}" decoding="async" loading="lazy" width="${change.width ?? item.photo.width}" height="${item.photo.height}" class="product__img">`;
  } else {
    media = `<span class="product__plate">${svg(part.plate, 'icon--fine')}</span>`;
  }
  const meta = part.code ? `${escape(part.brand)}<span class="sep" aria-hidden="true">&nbsp;·</span> <span class="t-code">${escape(part.code)}</span>` : escape(part.brand);
  return `<li class="catalog-grid__item"><article class="product"> <div class="product__media${item.photo ? ' product__media--photo' : ''}"> ${part.tag ? `<span class="tag">${part.tag}</span> ` : ''}${media} </div>`
    + ` <div class="product__body"> ${part.category ? `<p class="product__cat label">${escape(part.category)}</p> ` : ''}<h3 class="product__name t-h3">${escape(part.name)}</h3> <p class="product__meta t-small">${meta}</p> </div>`
    + ` <div class="product__actions"> <a class="product__action product__action--sheet" href="${escape(part.sheet)}" aria-label="Ver ficha: ${escape(item.name)}"><span>Ver ficha<span class="vh">: ${escape(change.sheetSuffix ?? item.name)}</span></span>${svg('arrow-right', 'icon--18')}</a>`
    + ` <a class="product__action product__action--quote" href="${escape(part.quote)}"${part.pageLink ? ` data-page-link="${escape(part.pageLink)}"` : ''} aria-label="Cotizar: ${escape(item.name)}"><span>Cotizar<span class="vh">: ${escape(item.name)}</span></span>${svg('whatsapp', 'icon--18')}</a> </div></article></li>`;
}

/** 49 productos sintéticos: con foto de archivo, con foto de una dirección, sin código, sin categoría y uno de ejemplo, y los demás sin foto. */
function catalog() {
  const list = Array.from({ length: 49 }, (_, index) => product(index + 1));
  list[0] = product(1, { photo: { width: 1000, height: 800, alt: 'Guante sintético visto de frente', files: files(1) } });
  list[1] = product(2, { photo: { width: 900, height: 600, alt: 'Lente sintético', url: 'https://fabricante.example/lente.jpg' } });
  list[2] = product(3, { code: '' });
  list[3] = product(4, { categoryIds: [], categoryNames: [] });
  list[4] = product(5, { isExample: true, brandId: null, brandName: 'Marca de ejemplo' });
  list[5] = product(6, { categoryIds: ['soldadura', 'manos'], categoryNames: ['Soldadura', 'Protección de manos'], variants: [{ code: 'SP-6-8', label: 'Talla 8' }] });
  return list;
}

/** La salida de un catálogo de dos páginas con su índice. `changes[n]` cambia la tarjeta n (desde 0); `cards` reemplaza la lista de tarjetas. */
function tree({ site = SITE, list = catalog(), changes = {}, index = buildCatalogIndex(list), cards = list, extra = {} } = {}) {
  const html = cards.map((item, position) => cardHtml(item, site, changes[position]));
  const grid = items => `<section class="catalog-grid"><ul class="catalog-grid__list">${items.join('')}</ul></section>`;
  const out = {
    'index.html': doc('Inicio', '<h1>Inicio</h1>', site && `${site}/`),
    'catalogo/index.html': doc('Catálogo', `<h1>Catálogo</h1>${grid(html.slice(0, 48))}`, site && `${site}/catalogo/`),
    'catalogo/pagina/2/index.html': doc('Catálogo, página 2 de 2', `<h1>Catálogo</h1>${grid(html.slice(48))}`, site && `${site}/catalogo/pagina/2/`),
    ...extra,
  };
  if (index !== null) out[CATALOG_INDEX_FILE] = typeof index === 'string' ? index : JSON.stringify(index);
  return out;
}

async function check(files) {
  const directory = await makeTree(files);
  try {
    return (await checkMarkup(directory, { checks: CARD_CHECKS })).problems.map(problem => `${problem.file}: ${problem.message}`);
  } finally {
    await removeTree(directory);
  }
}

test('la comprobación de las tarjetas está en CHECKS, documentada en el script y en --rules', async () => {
  assert.deepEqual(CARD_CHECKS.map(entry => entry.id), ['R-TARJETA-01']);
  assert.equal(CATALOG_INDEX_FILE, 'catalogo/indice.json');
  const source = await readFile(join(ROOT, 'scripts', 'check-markup.mjs'), 'utf8');
  assert.match(source, /\/\/ R-TARJETA-01 · /);
  const { stdout } = await promisify(execFile)(process.execPath, [join(ROOT, 'scripts', 'check-markup.mjs'), '--rules']);
  assert.match(stdout, /^R-TARJETA-01 {2}Cada tarjeta de las páginas del catálogo/m);
  assert.ok(stdout.split('\n').filter(line => /^[A-Z][\w-]* {2}/.test(line)).length === CHECKS.length);
});

test('las tarjetas que dicen lo mismo que su entrada del índice, en su orden, pasan: con dirección pública y sin ella', async () => {
  assert.deepEqual(await check(tree()), []);
  assert.deepEqual(await check(tree({ site: null })), []);
});

test('una retícula dentro de un <template> (la plantilla de los resultados) no es una página del catálogo', async () => {
  const template = `<template><section class="catalog-grid"><ul class="catalog-grid__list"><li class="catalog-grid__item"><article class="product"></article></li></ul></section></template>`;
  const files = tree();
  files['catalogo/index.html'] = files['catalogo/index.html'].replace('<h1>Catálogo</h1>', `<h1>Catálogo</h1>${template}`);
  assert.deepEqual(await check(files), []);
});

test('cada campo distinto en una tarjeta es un problema, con la tarjeta y lo que difiere', async () => {
  const cases = [
    [{ 9: { name: 'Producto sintético de prueba 99' } }, /tarjeta 10 \(posición 10 del índice, \/productos\/producto-sintetico-10\/\): el nombre es «Producto sintético de prueba 99» y no «Producto sintético de prueba 10»/],
    [{ 9: { sheetSuffix: 'Producto sintético' } }, /el sufijo oculto de «Ver ficha» es «: Producto sintético» y no «: Producto sintético de prueba 10»/],
    [{ 9: { category: 'Protección de cabeza' } }, /la categoría es «Protección de cabeza» y no «Protección de manos»/],
    [{ 3: { category: 'Protección de manos' } }, /lleva la categoría «Protección de manos» y el producto no tiene categoría/],
    [{ 9: { brand: 'Marca Beta' } }, /el renglón de marca y código es «Marca Beta\u00a0· SP-10» y no «Marca Alfa\u00a0· SP-10»/],
    [{ 9: { code: '' } }, /el renglón de marca y código es «Marca Alfa» y no «Marca Alfa\u00a0· SP-10»/],
    [{ 2: { code: 'SP-3' } }, /el renglón de marca \(sin código\) es «Marca Alfa\u00a0· SP-3» y no «Marca Alfa»/],
    [{ 9: { sheet: '/productos/producto-sintetico-11/' } }, /la tarjeta 10 de la página 1 lleva a \/productos\/producto-sintetico-11\/ y el índice tiene en esa posición \(10\) \/productos\/producto-sintetico-10\//],
    [{ 9: { quote: quoteHref(product(10), SITE).replace('%20', '+') } }, /la dirección de «Cotizar» no es la de sus campos: difieren desde el carácter \d+/],
    [{ 9: { quote: quoteHref(product(10), null) } }, /la dirección de «Cotizar» no es la de sus campos/],
    [{ 9: { pageLink: '/productos/producto-sintetico-10/' } }, /«Cotizar» lleva data-page-link="\/productos\/producto-sintetico-10\/" y el sitio tiene dirección pública/],
    [{ 0: { srcset: `${files(1)[0]} 320w, ${files(1)[1]} 641w` } }, /el srcset de la foto es «.*641w» y no «.*640w»/],
    [{ 0: { src: files(1)[0] } }, /el src de la foto es/],
    [{ 0: { sizes: '320px' } }, /el sizes de la foto es «320px»/],
    [{ 0: { width: 1001 } }, /el width de la foto es «1001» y no «1000»/],
    [{ 0: { alt: 'Otra foto' } }, /el alt de la foto es «Otra foto» y no «Guante sintético visto de frente»/],
    [{ 9: { plate: 'cat-cabeza' } }, /el pictograma no es el del kit para su primera categoría \(manos: «cat-manos»\)/],
    [{ 3: { plate: 'cat-manos' } }, /el pictograma no es el del kit para su primera categoría \(sin categoría: «package»\)/],
    [{ 5: { plate: 'cat-manos' } }, /el pictograma no es el del kit para su primera categoría \(soldadura: «cat-soldadura»\)/],
    [{ 4: { tag: undefined } }, /el producto es un ejemplo y la tarjeta no lleva una etiqueta «Ejemplo»/],
    [{ 9: { tag: 'Ejemplo' } }, /lleva la etiqueta «Ejemplo» \(\.tag\) y el producto no es un ejemplo/],
  ];
  for (const [changes, expected] of cases) {
    const problems = await check(tree({ changes }));
    assert.equal(problems.length, 1, `${JSON.stringify(changes)}: ${problems.join('\n')}`);
    assert.match(problems[0], expected);
  }
});

test('sin dirección pública, «Cotizar» lleva data-page-link con la ruta de la ficha', async () => {
  const missing = await check(tree({ site: null, changes: { 9: { pageLink: null } } }));
  assert.equal(missing.length, 1);
  assert.match(missing[0], /el data-page-link de «Cotizar» falta; lleva «\/productos\/producto-sintetico-10\/»/);
  const wrong = await check(tree({ site: null, changes: { 9: { pageLink: '/productos/otro/' } } }));
  assert.match(wrong.join('\n'), /el data-page-link de «Cotizar» es «\/productos\/otro\/» y no «\/productos\/producto-sintetico-10\/»/);
});

test('el índice lleva exactamente los productos de las páginas, en su orden', async () => {
  const list = catalog();
  // Dos tarjetas cambiadas de lugar: cada una es un problema.
  const swapped = [...list];
  [swapped[10], swapped[11]] = [swapped[11], swapped[10]];
  const order = await check(tree({ cards: swapped }));
  assert.equal(order.length, 2);
  assert.match(order[0], /tarjeta 11 de la página 1 lleva a \/productos\/producto-sintetico-12\/ y el índice tiene en esa posición \(11\) \/productos\/producto-sintetico-11\//);
  // Un producto de más en el índice: la página 2 lleva menos tarjetas que su tramo y la suma no cuadra.
  const more = await check(tree({ index: buildCatalogIndex([...list, product(50)]) }));
  assert.deepEqual(more, [
    'catalogo/index.html: el índice del catálogo lleva 50 productos y las páginas del catálogo suman 49 tarjetas: lleva exactamente los productos de las páginas',
    'catalogo/pagina/2/index.html: la página 2 lleva 1 tarjetas y el índice tiene 2 productos para ella (de la posición 49 en adelante)',
  ]);
  // Uno de menos: la última tarjeta no tiene entrada.
  const fewer = await check(tree({ index: buildCatalogIndex(list.slice(0, 48)) }));
  assert.equal(fewer.length, 2);
  assert.match(fewer[0], /el índice del catálogo lleva 48 productos y las páginas del catálogo suman 49 tarjetas/);
  assert.match(fewer[1], /la página 2 lleva 1 tarjetas y el índice tiene 0 productos para ella/);
});

test('sin índice, o con uno que no se lee, falla en la página 1 y no compara nada más', async () => {
  assert.deepEqual(await check(tree({ index: null })), ['catalogo/index.html: falta el índice del catálogo (catalogo/indice.json): la búsqueda y los filtros lo leen']);
  const damaged = await check(tree({ index: '{"version":1,"brands":[],"categories":[],"products":[],"precio":1}' }));
  assert.equal(damaged.length, 1);
  assert.match(damaged[0], /^catalogo\/index\.html: el índice del catálogo \(catalogo\/indice\.json\) no se lee: /);
  const cut = await check(tree({ index: JSON.stringify(buildCatalogIndex(catalog())).slice(0, -20) }));
  assert.equal(cut.length, 1);
  assert.match(cut[0], /no se lee/);
});

test('una página que no es del catálogo no se compara', async () => {
  const files = tree();
  files['categorias/manos/index.html'] = files['catalogo/index.html'].replace(/producto-sintetico-1\//g, 'otro/');
  assert.deepEqual(await check(files), []);
});

test('la plantilla de los resultados (CatalogTemplates) no es una tarjeta ni un paginador de la página: V-06, A-02c, R-FOTO-01 y R-PAGINA-01 no la leen', async () => {
  // Como la imprime CatalogTemplates: la tarjeta con todas sus partes y sin datos, y el paginador sin números.
  const emptyCard = '<div class="catalog-grid"><ul class="catalog-grid__list"><li class="catalog-grid__item"><article class="product"> <div class="product__media"> '
    + '<img alt="" decoding="async" loading="lazy" class="product__img"><span class="product__plate"></span> </div> <div class="product__body"> <p class="product__cat label"></p> '
    + '<h3 class="product__name t-h3"></h3> <p class="product__meta t-small"><span class="sep" aria-hidden="true">&nbsp;·</span> <span class="t-code"></span></p> </div> '
    + '<div class="product__actions"> <a class="product__action product__action--sheet" href="/catalogo/" aria-label="Ver ficha"><span>Ver ficha<span class="vh">: </span></span></a> '
    + '<a class="product__action product__action--quote" href="https://wa.me/5212214002219?text=Hola" aria-label="Cotizar"><span>Cotizar<span class="vh">: </span></span></a> </div></article></li></ul></div>';
  const emptyPager = '<nav class="pager" aria-label="Páginas de resultados"><a class="pager__step pager__step--prev cell-link" href="/catalogo/" rel="prev"><span>Anterior</span></a><span class="pager__fill" aria-hidden="true"></span> '
    + '<div class="pager__main"><p class="pager__status t-small"></p><ol class="pager__list"><li class="pager__gap" aria-hidden="true">…</li><li><span class="pager__number pager__number--current" aria-current="page"><span class="vh">Página </span></span></li>'
    + '<li><a class="pager__number" href="/catalogo/"><span class="vh">Página </span></a></li></ol></div> <a class="pager__step pager__step--next cell-link" href="/catalogo/" rel="next"><span>Siguiente</span></a><span class="pager__fill" aria-hidden="true"></span></nav>';
  const ids = ['V-06', 'A-02c', 'R-FOTO-01', 'R-PAGINA-01', 'R-TARJETA-01'];
  const checks = CHECKS.filter(check => ids.includes(check.id));
  const run = async files => {
    const directory = await makeTree(files);
    try {
      return (await checkMarkup(directory, { checks })).problems.map(problem => problem.id);
    } finally {
      await removeTree(directory);
    }
  };
  const list = catalog().slice(0, 40);
  const withTemplate = tree({ list, cards: list });
  delete withTemplate['catalogo/pagina/2/index.html'];
  withTemplate['catalogo/index.html'] = withTemplate['catalogo/index.html'].replace('</main>', `<template data-catalog-templates>${emptyCard}${emptyPager}</template></main>`);
  assert.deepEqual(await run(withTemplate), []);
  // Las mismas piezas fuera de una plantilla sí se revisan.
  const outside = { ...withTemplate, 'catalogo/index.html': withTemplate['catalogo/index.html'].replace(/<\/?template[^>]*>/g, '') };
  assert.deepEqual([...new Set(await run(outside))].sort(), ['A-02c', 'R-FOTO-01', 'R-PAGINA-01', 'V-06']);
});
