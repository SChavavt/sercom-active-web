import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { checkMarkup, cssSelectors, expectedLocation, listingOf, parseHtml, routeOf, selectorAttributes, selectorClasses, textOf } from '../scripts/check-markup.mjs';
import { makeTree, removeTree, ROOT } from './helpers.mjs';

// ---------------------------------------------------------------------------------------------------
// Un sitio mínimo con la cabecera tal como la escribe SiteHeader, configurable para romper cada comprobación.
// ---------------------------------------------------------------------------------------------------

/**
 * Cabecera de una página.
 * @param {{ search?: boolean, categories?: boolean, marks?: Record<string, string>, classes?: Record<string, string>, order?: string[] }} [options]
 *   `marks`: aria-current por entrada («nav:/marcas/», «nav:categorias», «cat:/categorias/manos/», «cta», «logo»).
 *   `classes`: clases de navegación, búsqueda, campo y botón.
 *   `order`: orden de las piezas de la cabecera (por omisión el de SiteHeader).
 */
const ORDER = ['logo', 'searchButton', 'menuButton', 'nav', 'form', 'wa', 'cta'];
function header({ search = true, categories = true, marks = {}, classes = {}, order = ORDER } = {}) {
  const c = {
    nav: 'masthead__nav', list: 'masthead__nav-list', link: 'masthead__nav-link', cat: 'masthead__nav-cat', quote: 'masthead__nav-item--quote',
    search: 'masthead__search', input: 'masthead__search-input', button: 'masthead__search-btn', ...classes,
  };
  const current = key => (marks[key] ? ` aria-current="${marks[key]}"` : '');
  const link = (href, label) => `<li><a class="${c.link}" href="${href}"${current(`nav:${href}`)}>${label}</a></li>`;
  const searchButton = search ? '<button class="masthead__btn masthead__btn--search" type="button" aria-expanded="false" aria-controls="buscador" data-toggle="search"><span class="label">Buscar</span></button>' : '';
  const menuButton = '<button class="masthead__btn masthead__btn--menu" type="button" aria-expanded="false" aria-controls="menu" data-toggle="menu"><span class="label">Menú</span></button>';
  const cats = categories
    ? `<li><details class="${c.cat}"><summary class="${c.link}"${current('nav:categorias')}>Categorías<svg class="icon" width="20" height="20"><path d="M0 0"/></svg></summary><div class="catpanel"><ul class="catpanel__list grid12">`
      + `<li class="span-2"><a class="catpanel__link cell-link" href="/categorias/manos/"${current('cat:/categorias/manos/')}><span>Protección de manos</span></a></li>`
      + `<li class="span-2"><a class="catpanel__link cell-link" href="/categorias/cabeza/"${current('cat:/categorias/cabeza/')}><span>Protección de cabeza</span></a></li>`
      + `<li class="catpanel__all"><a class="catpanel__link catpanel__link--all cell-link" href="/catalogo/"${current('cat:todo')}><span>Ver todo el catálogo</span></a></li></ul></div></details></li>`
    : '';
  const nav = `<nav class="${c.nav} span-4" id="menu" aria-label="Principal"><ul class="${c.list}">${link('/catalogo/', 'Catálogo')}${cats}${link('/marcas/', 'Marcas')}`
    + `<li class="${c.quote}">${link('/cotizar/', 'Cotizar mi lista').slice(4, -5)}</li>${link('/contacto/', 'Contacto')}</ul></nav>`;
  const form = search
    ? `<form class="${c.search} span-3" id="buscador" role="search" aria-label="Buscar en el catálogo" action="/catalogo/" method="get"><label class="vh" for="q">Buscar</label>`
      + `<span class="masthead__search-field"><input class="${c.input}" id="q" name="q" type="search" placeholder="Buscar en el catálogo" /><span class="masthead__search-hint" aria-hidden="true"><span>Buscar en el catálogo</span></span></span><button class="${c.button}" type="submit" aria-label="Buscar"><svg class="icon" width="20" height="20"></svg></button></form>`
    : '';
  return `<header class="site-header"><div class="utility"><ul class="utility__group"><li class="utility__item">Puebla, México</li></ul></div>`
    + '<div class="masthead grid12">'
    + order.map(piece => ({
      logo: `<a class="masthead__logo span-2" href="/"${current('logo')}><img src="/logo.svg" width="156" height="59" alt="Sercom Active" /></a>`,
      searchButton, menuButton, nav, form,
      wa: '<a class="masthead__wa" href="https://wa.me/5212214002219">WhatsApp</a>',
      cta: `<a class="masthead__cta span-2" href="/cotizar/"${current('cta')}><span>Cotizar mi lista</span></a>`,
    })[piece]).join('')
    + '</div></header>';
}
const dock = (marks = {}) => `<nav class="dock" aria-label="Acciones rápidas"><a class="dock__link" href="/cotizar/"${marks['dock:/cotizar/'] ? ` aria-current="${marks['dock:/cotizar/']}"` : ''}><span>Cotizar mi lista</span></a><a class="dock__link dock__link--wa" href="https://wa.me/5212214002219"><span>WhatsApp</span></a></nav>`;
// El pie por omisión no lleva enlaces: las pruebas del pie lo sustituyen con `withFooter`.
const EMPTY_FOOTER = '<footer class="site-footer"><p class="label">Sercom Active</p></footer>';
// El script de la cabecera, como lo escribe SiteHeader: nombra los ganchos de los botones Menú y Buscar, así que sus
// botones tienen función (R-RULE-30a).
const HEADER_SCRIPT = '<script type="module">const b=document.querySelectorAll(`[data-toggle="menu"],[data-toggle="search"]`);b.forEach(x=>x.addEventListener(`click`,()=>{}));</script>';
const page = (options = {}, body = '<h1>Página</h1>') => `<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>Prueba</title></head><body><a class="skip-link" href="#contenido">Saltar al contenido</a>`
  + `<div class="sheet">${header(options)}<main id="contenido" tabindex="-1">${body}</main>${EMPTY_FOOTER}</div>${dock(options.marks)}${HEADER_SCRIPT}</body></html>`;
const STYLE = '.masthead__nav{display:flex}.masthead__search{display:flex}.masthead__search-input{flex:1}.masthead__search-btn{width:44px}.masthead__nav-link{padding:0 12px}@media (max-width:1099px){.masthead__nav,.masthead__search{position:absolute;display:none}html:not(.js) .masthead__nav{display:flex}}';

/** Revisa un sitio temporal (una portada correcta más `files`) con solo las comprobaciones indicadas. */
async function check(files, { ids, preview = true } = {}) {
  const directory = await makeTree({ 'index.html': page({ marks: { logo: 'page' } }), '_astro/sitio.css': STYLE, ...files });
  try {
    const result = await checkMarkup(directory, { preview });
    return ids ? result.problems.filter(problem => ids.includes(problem.id)) : result.problems;
  } finally {
    await removeTree(directory);
  }
}

// ---------------------------------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------------------------------

test('el lector de HTML arma el árbol con elementos vacíos, autocerrados y texto sin interpretar', () => {
  const { root, styles } = parseHtml('<div id="a"><img src="x.png"><svg><path d="M0"/></svg><p>Uno &amp; dos</p><script>const s = "<nav class=\'nav\'>";</script><style>.x{color:red}</style></div><span>fin</span>');
  const [div, span] = root.children;
  assert.equal(div.attributes.get('id'), 'a');
  assert.deepEqual(div.children.map(child => child.name), ['img', 'svg', 'p', 'script', 'style']);
  assert.equal(div.children[1].children[0].name, 'path');
  assert.deepEqual(div.children[2].text, ['Uno & dos']);
  assert.equal(div.children[3].children.length, 0, 'el contenido de <script> no se interpreta');
  assert.deepEqual(styles, ['.x{color:red}']);
  assert.equal(span.name, 'span');
});

test('el texto de un elemento se lee en el orden del documento, con el de sus hijos en su lugar', () => {
  const { root } = parseHtml('<p>Uno <b>dos</b> tres <i>cua<u>tro</u></i></p><a><span>Cotizar</span> ahora</a><h2>Produc<b>to</b> &amp; más</h2><title>Inicio · Sitio</title>');
  const [p, a, h2, title] = root.children;
  assert.equal(textOf(p), 'Uno dos tres cua tro');
  assert.deepEqual(p.content.map(part => (typeof part === 'string' ? part : `<${part.name}>`)), ['Uno ', '<b>', ' tres ', '<i>']);
  assert.deepEqual(p.text, ['Uno ', ' tres '], 'el texto directo sigue aparte');
  assert.equal(textOf(a), 'Cotizar ahora');
  assert.equal(textOf(h2), 'Produc to & más');
  assert.equal(textOf(title), 'Inicio · Sitio');
  assert.equal(textOf(root), 'Uno dos tres cua tro Cotizar ahora Produc to & más Inicio · Sitio');
});

test('los selectores y sus clases se leen de cada regla, también dentro de @media', () => {
  const css = '/* .nav comentario */ .a,.b .c:hover{x:1}@media (max-width:1099px){html:not(.js) .d,.e:is(.f, .g){y:2}}@keyframes k{from{z:0}50%{z:1}}.h[data-x="{.nav}"]{w:0}.i::before{content:"}.nav{"}';
  assert.deepEqual(cssSelectors(css), ['.a', '.b .c:hover', 'html:not(.js) .d', '.e:is(.f, .g)', '.h[data-x="{.nav}"]', '.i::before']);
  assert.deepEqual(selectorClasses('.masthead__nav.is-open > .nav__link::after'), ['masthead__nav', 'is-open', 'nav__link']);
  // Los escapes se leen como el navegador; lo que va dentro de un atributo o de una cadena no es una clase.
  assert.deepEqual(selectorClasses('.se\\61 rch .na\\v .\\6e av__link:not(.x)[data-x=".y"]'), ['search', 'nav', 'nav__link', 'x']);
  assert.deepEqual(selectorAttributes('main [class~="nav" i] [data-x=a][class|=b], [CLASS^=se\\61 rch]'), [
    { operator: '~=', value: 'nav', insensitive: true }, { operator: '|=', value: 'b', insensitive: false }, { operator: '^=', value: 'search', insensitive: false },
  ]);
});

test('la ruta de cada página sale de su archivo', () => {
  assert.equal(routeOf('index.html'), '/');
  assert.equal(routeOf('marcas/ansell/index.html'), '/marcas/ansell/');
  assert.equal(routeOf('categorias/manos/pagina/2/index.html'), '/categorias/manos/pagina/2/');
  assert.equal(routeOf('404.html'), '/404.html');
});

// ---------------------------------------------------------------------------------------------------
// U-07: nombres de la cabecera
// ---------------------------------------------------------------------------------------------------

test('U-07: la cabecera con nombres de su bloque pasa, en vista previa y en producción', async () => {
  assert.deepEqual(await check({ 'marcas/index.html': page({ marks: { 'nav:/marcas/': 'page' } }) }, { ids: ['U-07'] }), []);
  assert.deepEqual(await check({ 'index.html': page({ search: false, categories: false, marks: { logo: 'page' } }) }, { ids: ['U-07'], preview: false }), []);
  // Clases y selectores de atributo que solo se parecen a los retirados.
  const similar = '.navegacion{x:0}.searchbox{x:0}.catalog-search__input{x:0}.search-x{x:0}.catalog-nav__list{x:0}.masthead--no-search .masthead__nav-list{x:0}'
    + '[class*="catalog-nav"]{x:0}[class^="masthead"]{x:0}[data-x~=nav]{x:0}[class]{x:0}.h[data-x="{.nav}"]{x:0}:is(.navegacion,.searchbox){x:0}.i::before{content:".nav"}';
  assert.deepEqual(await check({ '_astro/pagina.css': similar }, { ids: ['U-07'] }), []);
});

test('U-07: una regla de estilo con .nav, .search, .search__input o .search__btn falla', async () => {
  for (const css of ['.nav{display:flex}', '@media (max-width:1099px){.nav.is-open{display:flex}}', 'html:not(.js) .search{display:flex}', '.search__input::placeholder{color:red}', '.a,.search__btn:hover{x:0}']) {
    const problems = await check({ '_astro/otra.css': css }, { ids: ['U-07'] });
    assert.equal(problems.length, 1, css);
    assert.equal(problems[0].file, '_astro/otra.css');
  }
  const inline = await check({ 'pagina/index.html': page().replace('</head>', '<style>.nav{x:0}</style></head>') }, { ids: ['U-07'] });
  assert.deepEqual(inline.map(problem => problem.file), ['pagina/index.html <style> 1']);
});

test('U-07: los hijos del bloque .nav o .search, los selectores de atributo y los escapes también fallan', async () => {
  const cases = [
    // Los hijos que conservaban el nombre genérico: una página con un bloque .nav propio heredaba sus reglas.
    '.nav__item--quote{display:none}', '.nav__list>li{background:#fff}', '.nav__link{min-height:60px}', '.nav__cat{display:flex}', '.search--abierta{x:0}',
    // Otras formas de escribir los mismos nombres.
    '[class~=nav]{display:none}', '[class="search"]{display:none}', '[class~="nav" i]{x:0}', "[class|='search']{x:0}", '[class^=nav]{x:0}',
    '[class*="nav__l"]{x:0}', '[class$="__btn"]{x:0}', '[class*=" search "]{x:0}', 'main [class~=search__input]{x:0}',
    '.se\\61 rch{display:none}', '.na\\v{x:0}', '.\\6e av__link{x:0}',
  ];
  for (const css of cases) {
    const problems = await check({ '_astro/otra.css': css }, { ids: ['U-07'] });
    assert.equal(problems.length, 1, `${css} → ${JSON.stringify(problems.map(problem => problem.message))}`);
  }
});

test('U-07: una parte del valor que toca un espacio por un lado y su borde por el otro puede ser una palabra entera', async () => {
  // «nav » está en «nav x»; « search», en «x search»; «x nav», en «x nav»; «x na», al principio de «x nav».
  const cases = [
    '[class*="nav "]{display:none}', '[class*=" search"]{display:none}', '[class*="x nav"]{x:0}', '[class*="av x"]{x:0}', '[class*="h__input y"]{x:0}',
    '[class*=" nav__link"]{x:0}', '[class*=" nav__otro"]{x:0}', '[class^="x na"]{x:0}', '[class^="x nav__"]{x:0}', '[class$="av x"]{x:0}', '[class$="search x"]{x:0}',
    '[class*="NAV " i]{x:0}', '[class*=" "]{x:0}', '[class^=" na"]{x:0}',
  ];
  for (const css of cases) {
    const problems = await check({ '_astro/otra.css': css }, { ids: ['U-07'] });
    assert.equal(problems.length, 1, `${css} → ${JSON.stringify(problems.map(problem => problem.message))}`);
  }
  // Partes que no pueden ser una de esas palabras entera.
  const near = '[class*="navy"]{x:0}[class*="research"]{x:0}[class*="masthead__nav"]{x:0}[class*="x navy"]{x:0}[class*="anav "]{x:0}[class^="na x"]{x:0}'
    + '[class$="x av"]{x:0}[class*="NAV "]{x:0}[class*="catalog-nav "]{x:0}[class*=" searchbox"]{x:0}';
  assert.deepEqual(await check({ '_astro/pagina.css': near }, { ids: ['U-07'] }), []);
});

test('U-07: «|=» con un valor que, seguido de un guion, empieza una clase retirada falla', async () => {
  // «[class|="nav-"]» selecciona class="nav--open …" (el valor seguido de «-»), y nav--open es del bloque .nav.
  for (const css of ['[class|="nav-"]{display:none}', '[class|="search-"]{x:0}', '[class|=nav]{x:0}', '[class|="NAV-" i]{x:0}']) {
    const problems = await check({ '_astro/otra.css': css }, { ids: ['U-07'] });
    assert.equal(problems.length, 1, `${css} → ${JSON.stringify(problems.map(problem => problem.message))}`);
  }
  // «nav_-…», «na-…» o «NAV-…» (sin «i») nunca son clases retiradas.
  assert.deepEqual(await check({ '_astro/pagina.css': '[class|="nav_"]{x:0}[class|=na]{x:0}[class|="NAV-"]{x:0}[class|="masthead__nav"]{x:0}' }, { ids: ['U-07'] }), []);
});

test('U-07: «^=» y «*=» con una palabra que termina en guion y empieza en un límite se leen como «|=»', async () => {
  // «[class^="nav-"]» selecciona class="nav--open": la palabra «nav-» empieza la clase y nav--… es del bloque .nav.
  for (const css of ['[class^="nav-"] { display: none }', '[class*=" nav-"]{display:none}', '[class^="search-"]{x:0}', '[class^="nav--"]{x:0}',
    '[class*="x nav-"]{x:0}', '[class*=" search-"]{x:0}', '[class^="NAV-" i]{x:0}', '[class^="x nav-"]{x:0}',
    // «nav_» empieza nav__list: ya fallaba y sigue fallando.
    '[class^="nav_"]{x:0}']) {
    const problems = await check({ '_astro/otra.css': css }, { ids: ['U-07'] });
    assert.equal(problems.length, 1, `${css} → ${JSON.stringify(problems.map(problem => problem.message))}`);
  }
  // Sin límite a la izquierda, sin el guion de una familia retirada o con otras mayúsculas (sin «i») no es una clase retirada.
  const near = '[class^="navy"]{x:0}[class*="masthead__nav"]{x:0}[class^="masthead"]{x:0}[class^="NAV-"]{x:0}[class^="na-"]{x:0}[class*="catalog-nav-"]{x:0}'
    + '[class^="search-x"]{x:0}[class$="nav-"]{x:0}[class*="anav-"]{x:0}[class^="masthead__nav-"]{x:0}[class*=" -"]{x:0}[class^="x-nav-"]{x:0}[class^="x nav- y"]{x:0}';
  assert.deepEqual(await check({ '_astro/pagina.css': near }, { ids: ['U-07'] }), []);
});

test('U-07: un selector de atributo con espacio de nombres (*|, |, ns|) se lee igual', async () => {
  for (const css of ['[*|class~=nav]{display:none}', '[|class~=nav]{x:0}', '[svg|class="search"]{x:0}', '[*|CLASS*=" search"]{x:0}']) {
    const problems = await check({ '_astro/otra.css': css }, { ids: ['U-07'] });
    assert.equal(problems.length, 1, `${css} → ${JSON.stringify(problems.map(problem => problem.message))}`);
  }
  assert.deepEqual(selectorAttributes('[*|class~=nav][svg|class|=x][|data-x=nav]'), [{ operator: '~=', value: 'nav', insensitive: false }, { operator: '|=', value: 'x', insensitive: false }]);
  // «class|=» sigue siendo el operador |=, no un espacio de nombres.
  assert.deepEqual(selectorAttributes('[class|=nav]'), [{ operator: '|=', value: 'nav', insensitive: false }]);
  assert.deepEqual(await check({ '_astro/pagina.css': '[*|class~=navy]{x:0}[*|data-x~=nav]{x:0}' }, { ids: ['U-07'] }), []);
});

test('U-07: una clase retirada en una regla anidada, también dentro de una regla condicional anidada, falla', async () => {
  for (const css of ['.masthead { .nav { color: red } }', '.x { @media screen { .nav__link { color: red } } }', '.x{&.search{color:red}}',
    '.x{color:red;@supports (display:grid){@layer y{[class~="search__input"]{x:0}}}}', '.x{.y{.nav--abierta{x:0}}}']) {
    const problems = await check({ '_astro/otra.css': css }, { ids: ['U-07'] });
    assert.equal(problems.length, 1, `${css} → ${JSON.stringify(problems.map(problem => problem.message))}`);
  }
  assert.deepEqual(cssSelectors('.masthead { .nav { color: red } } .x { @media screen { display: none; .nav__link { color: red } } }'), ['.masthead', '.nav', '.x', '.nav__link']);
  assert.deepEqual(await check({ '_astro/pagina.css': '.masthead{.masthead__nav{color:red}@media screen{.navy{x:0}&.searchbox{x:0}}}' }, { ids: ['U-07'] }), []);
});

test('U-07: la cabecera que usa las clases genéricas o no usa las de su bloque falla', async () => {
  const cases = [
    [{ nav: 'nav' }, 2], [{ nav: 'masthead__nav nav' }, 1], [{ search: 'search' }, 2], [{ input: 'search__input' }, 2], [{ button: 'search__btn' }, 2], [{ nav: 'navegacion' }, 1],
    // Los hijos con los nombres anteriores (uno por cada elemento que los lleva: 4 enlaces y el resumen Categorías).
    [{ list: 'nav__list' }, 1], [{ link: 'nav__link' }, 5], [{ cat: 'nav__cat' }, 1], [{ quote: 'nav__item--quote' }, 1],
  ];
  for (const [classes, count] of cases) {
    const problems = await check({ 'pagina/index.html': page({ classes }) }, { ids: ['U-07'] });
    assert.equal(problems.length, count, JSON.stringify(classes));
    assert.ok(problems.every(problem => problem.file === 'pagina/index.html'));
  }
  // En vista previa la búsqueda debe existir; una página sin cabecera nunca pasa.
  assert.equal((await check({ 'pagina/index.html': page({ search: false }) }, { ids: ['U-07'] })).length, 1);
  assert.deepEqual(await check({ 'pagina/index.html': page({ search: false }) }, { ids: ['U-07'], preview: false }), []);
  assert.equal((await check({ 'pagina/index.html': '<!doctype html><html><body><main>Sin cabecera</main></body></html>' }, { ids: ['U-07'] })).length, 1);
});

// ---------------------------------------------------------------------------------------------------
// U-03: orden de la cabecera
// ---------------------------------------------------------------------------------------------------

test('U-03: botones antes de los paneles y orden de computadora correcto pasan, con y sin búsqueda', async () => {
  assert.deepEqual(await check({ 'marcas/index.html': page() }, { ids: ['U-03'] }), []);
  assert.deepEqual(await check({ 'index.html': page({ search: false, categories: false, marks: { logo: 'page' } }) }, { ids: ['U-03'], preview: false }), []);
});

test('U-03: un botón después de su panel, o un orden de computadora distinto, falla', async () => {
  const cases = [
    // El orden anterior a la corrección: Menú al final y Buscar antes de la navegación.
    [['logo', 'searchButton', 'nav', 'form', 'wa', 'cta', 'menuButton'], 2],
    [['logo', 'menuButton', 'nav', 'searchButton', 'form', 'wa', 'cta'], 1],
    [['logo', 'searchButton', 'menuButton', 'form', 'nav', 'wa', 'cta'], 1],
    [['logo', 'searchButton', 'menuButton', 'nav', 'form', 'cta', 'wa'], 1],
    [['searchButton', 'menuButton', 'nav', 'logo', 'form', 'wa', 'cta'], 1],
  ];
  for (const [order, count] of cases) {
    const problems = await check({ 'pagina/index.html': page({ order }) }, { ids: ['U-03'] });
    assert.equal(problems.length, count, `${order.join(' ')} → ${JSON.stringify(problems.map(problem => problem.message))}`);
  }
  // Piezas que faltan: el botón Menú, o en vista previa la búsqueda con su botón.
  assert.equal((await check({ 'pagina/index.html': page({ order: ['logo', 'searchButton', 'nav', 'form', 'wa', 'cta'] }) }, { ids: ['U-03'] })).length, 1);
  assert.equal((await check({ 'pagina/index.html': page({ order: ['logo', 'menuButton', 'nav', 'form', 'wa', 'cta'] }) }, { ids: ['U-03'] })).length, 1);
  assert.equal((await check({ 'pagina/index.html': page({ search: false }) }, { ids: ['U-03'] })).length, 1);
  assert.equal((await check({ 'pagina/index.html': '<!doctype html><html><body><main>Sin cabecera</main></body></html>' }, { ids: ['U-03'] })).length, 1);
});

test('U-03: un tabindex positivo en la cabecera, o -1 en un botón o en una pieza del orden de computadora, falla', async () => {
  const cases = [
    // tabindex positivo: ese elemento pasa delante de todo lo demás al usar Tab.
    ['<a class="masthead__wa"', '<a tabindex="1" class="masthead__wa"'],
    ['<li class="utility__item">', '<li class="utility__item" tabindex="2">'],
    ['<span class="label">Buscar</span>', '<span class="label" tabindex=" +3x">Buscar</span>'],
    // tabindex="-1" (o cualquier negativo): el elemento sale del orden de Tab.
    ['data-toggle="menu"', 'data-toggle="menu" tabindex="-1"'],
    ['data-toggle="search"', 'data-toggle="search" tabindex="-1"'],
    ['<a class="masthead__logo span-2"', '<a tabindex="-1" class="masthead__logo span-2"'],
    ['<a class="masthead__wa"', '<a tabindex="-1" class="masthead__wa"'],
    ['<a class="masthead__cta span-2"', '<a tabindex="-2" class="masthead__cta span-2"'],
    ['<a class="masthead__nav-link" href="/marcas/"', '<a class="masthead__nav-link" tabindex="-1" href="/marcas/"'],
    ['<summary class="masthead__nav-link"', '<summary tabindex="-1" class="masthead__nav-link"'],
    ['<a class="catpanel__link cell-link" href="/categorias/manos/"', '<a tabindex="-1" class="catpanel__link cell-link" href="/categorias/manos/"'],
    ['<input class="masthead__search-input"', '<input tabindex="-1" class="masthead__search-input"'],
    ['<button class="masthead__search-btn"', '<button tabindex="-1" class="masthead__search-btn"'],
  ];
  for (const [from, to] of cases) {
    const html = page();
    assert.ok(html.includes(from), from);
    const problems = await check({ 'pagina/index.html': html.replace(from, to) }, { ids: ['U-03'] });
    assert.equal(problems.length, 1, `${to} → ${JSON.stringify(problems.map(problem => problem.message))}`);
    assert.match(problems[0].message, /tabindex/);
  }
  // El propio <header> también: con tabindex positivo pasaría delante de todo lo demás.
  for (const value of ['1', ' 2']) {
    const problems = await check({ 'pagina/index.html': page().replace('<header class="site-header"', `<header tabindex="${value}" class="site-header"`) }, { ids: ['U-03'] });
    assert.equal(problems.length, 1, `<header tabindex="${value}"> → ${JSON.stringify(problems.map(problem => problem.message))}`);
    assert.match(problems[0].message, /<header\.site-header> lleva tabindex/);
  }
  // tabindex="0", o -1 en lo que no se enfoca con Tab (la copia oculta del texto de ayuda), no cambian el orden.
  const fine = page().replace('<a class="masthead__wa"', '<a tabindex="0" class="masthead__wa"').replace('<span class="masthead__search-hint"', '<span tabindex="-1" class="masthead__search-hint"');
  assert.deepEqual(await check({ 'pagina/index.html': fine }, { ids: ['U-03'] }), []);
});

// ---------------------------------------------------------------------------------------------------
// U-05: ubicación actual
// ---------------------------------------------------------------------------------------------------

// Cada ruta con sus marcas correctas.
const LOCATIONS = {
  'index.html': { logo: 'page' },
  'catalogo/index.html': { 'nav:/catalogo/': 'page' },
  // Página 2 del catálogo: «Catálogo» lleva a la página 1, así que marca la sección.
  'catalogo/pagina/2/index.html': { 'nav:/catalogo/': 'true' },
  'marcas/index.html': { 'nav:/marcas/': 'page' },
  'marcas/ansell/index.html': { 'nav:/marcas/': 'true' },
  'marcas/ansell/pagina/3/index.html': { 'nav:/marcas/': 'true' },
  'categorias/manos/index.html': { 'nav:categorias': 'true', 'cat:/categorias/manos/': 'page' },
  // Página 2 de un listado: la categoría del panel lleva a la página 1, así que marca la sección («true»), no la página.
  'categorias/manos/pagina/2/index.html': { 'nav:categorias': 'true', 'cat:/categorias/manos/': 'true' },
  'productos/guante/index.html': { 'nav:/catalogo/': 'true' },
  'cotizar/index.html': { 'nav:/cotizar/': 'page', cta: 'page', 'dock:/cotizar/': 'page' },
  'contacto/index.html': { 'nav:/contacto/': 'page' },
  'solicitud-especial/index.html': {},
  'privacidad/index.html': {},
  '404.html': {},
};

test('U-05: las marcas esperadas salen de la ruta', () => {
  for (const [file, marks] of Object.entries(LOCATIONS)) assert.deepEqual(expectedLocation(routeOf(file)), marks, file);
  assert.deepEqual(expectedLocation('/catalogo/?q=guante'), { 'nav:/catalogo/': 'page' });
});

test('U-05: cada ruta con exactamente sus marcas pasa', async () => {
  const files = Object.fromEntries(Object.entries(LOCATIONS).map(([file, marks]) => [file, page({ marks })]));
  assert.deepEqual(await check(files, { ids: ['U-05'] }), []);
});

test('U-05: una marca que falta, sobra o lleva otro valor falla', async () => {
  const cases = [
    // Lo que hacía la cabecera antes de la corrección: la ficha no marcaba Catálogo y la barra fija no marcaba nada.
    ['productos/guante/index.html', {}],
    ['cotizar/index.html', { 'nav:/cotizar/': 'page', cta: 'page' }],
    ['marcas/ansell/index.html', { 'nav:/marcas/': 'page' }],
    ['categorias/manos/index.html', { 'nav:categorias': 'true' }],
    ['categorias/manos/index.html', { 'nav:categorias': 'true', 'cat:/categorias/manos/': 'page', 'cat:/categorias/cabeza/': 'page' }],
    ['catalogo/index.html', { 'nav:/catalogo/': 'page', 'cat:todo': 'page' }],
    ['catalogo/pagina/2/index.html', { 'nav:/catalogo/': 'page' }],
    ['catalogo/pagina/2/index.html', {}],
    ['solicitud-especial/index.html', { 'nav:/contacto/': 'page' }],
    ['404.html', { logo: 'page' }],
    ['index.html', { logo: 'page', 'nav:/catalogo/': 'true' }],
    ['contacto/index.html', { 'nav:/contacto/': 'page', 'dock:/cotizar/': 'page' }],
  ];
  for (const [file, marks] of cases) {
    const problems = await check({ [file]: page({ marks }) }, { ids: ['U-05'] });
    assert.equal(problems.length, 1, `${file} ${JSON.stringify(marks)} → ${JSON.stringify(problems.map(problem => problem.message))}`);
    assert.equal(problems[0].file, file);
  }
  // La entrada que debe marcarse no existe (sin Categorías en una página de categoría), o falta la barra fija.
  assert.equal((await check({ 'categorias/manos/index.html': page({ categories: false, marks: {} }) }, { ids: ['U-05'] })).length, 2);
  const withoutDock = page({ marks: { 'nav:/contacto/': 'page' } }).replace(/<nav class="dock"[\s\S]*?<\/nav>/, '');
  assert.equal((await check({ 'contacto/index.html': withoutDock }, { ids: ['U-05'] })).length, 1);
});

test('U-05: dentro de la navegación o de la barra fija, aria-current en un elemento que no es la entrada falla', async () => {
  const marcas = page({ marks: { 'nav:/marcas/': 'page' } });
  const cases = [
    // En /marcas/: la marca en el <li> de Contacto, en un <span> dentro de su enlace o en la lista.
    ['<li><a class="masthead__nav-link" href="/contacto/">', '<li aria-current="page"><a class="masthead__nav-link" href="/contacto/">'],
    ['href="/contacto/">Contacto</a>', 'href="/contacto/"><span aria-current="page">Contacto</span></a>'],
    ['<ul class="masthead__nav-list">', '<ul class="masthead__nav-list" aria-current="true">'],
    ['<div class="catpanel">', '<div class="catpanel" aria-current="page">'],
    // Y en la barra fija, dentro de un enlace.
    ['<span>WhatsApp</span></a></nav>', '<span aria-current="page">WhatsApp</span></a></nav>'],
  ];
  for (const [from, to] of cases) {
    assert.ok(marcas.includes(from), from);
    const problems = await check({ 'marcas/index.html': marcas.replace(from, to) }, { ids: ['U-05'] });
    assert.equal(problems.length, 1, `${to} → ${JSON.stringify(problems.map(problem => problem.message))}`);
    assert.match(problems[0].message, /no le corresponde/);
  }
});

// ---------------------------------------------------------------------------------------------------
// Contenido: celdas de relleno, dirección de correo, ruta de navegación y marcas de la página actual
// ---------------------------------------------------------------------------------------------------

const ADDRESS = 'ventas.puebla@sercomactive.com';
const EMAIL = '<span class="email"><span class="email__part">ventas.puebla@</span><wbr><span class="email__part">sercomactive.com</span></span>';
const crumbs = items => `<nav class="crumbs label" aria-label="Ruta de navegación"><ol class="crumbs__list">${items.join('')}</ol></nav>`;
const crumb = (label, href) => `<li class="crumbs__item"><a class="crumbs__link" href="${href}">${label}</a><span class="crumbs__sep" aria-hidden="true">/</span></li>`;
const crumbHere = label => `<li class="crumbs__item"><span aria-current="page">${label}</span></li>`;
const BRAND_MARK = '<span class="brand__mark" aria-hidden="true"></span>';
const brandCell = (href, name, extra = '', inside = '') => `<li class="span-3"><a class="brand cell-link" href="${href}"${extra}>${inside}<span>${name}</span><svg class="icon" width="20" height="20"></svg></a></li>`;
const brandCells = cells => `<ul class="brands grid12">${cells.join('')}<li class="span-3"><a class="brand brand--all cell-link" href="/marcas/"><span>Ver todas las marcas</span></a></li><li class="brands__fill span-3" aria-hidden="true"></li></ul>`;
const FOOTER_MARK = '<span class="footer__mark" aria-hidden="true"></span>';
const FOOTER_LINKS = [['/catalogo/', 'Catálogo'], ['/marcas/', 'Marcas'], ['/contacto/', 'Contacto'], ['/privacidad/', 'Privacidad']];
/** Pie con el enlace a `route` marcado como lo escribe SiteFooter; `change` altera ese pie para romper la regla. */
const footer = (route, change = html => html) => change('<footer class="site-footer"><a class="footer__logo" href="/"><img src="/logo.svg" width="194" height="73" alt="Sercom Active"></a><ul>'
  + FOOTER_LINKS.map(([href, label]) => `<li><a href="${href}"${href === route ? ` aria-current="page">${FOOTER_MARK}` : '>'}${label}</a></li>`).join('')
  + `</ul><a href="mailto:${ADDRESS}">${EMAIL}</a></footer>`);
/** Una página completa con pie. */
const withFooter = (route, body, change) => page({}, body).replace(EMPTY_FOOTER, footer(route, change));

test('U-04: una celda de relleno vacía, oculta y sin foco pasa; con contenido, visible para el lector o enfocable falla', async () => {
  const grid = fill => `<ul class="grid12"><li class="cell span-3">Uno</li>${fill}</ul>`;
  const good = ['<li class="grid-fill" aria-hidden="true" data-hide="lg md" style="--fill-lg:9"></li>', '<li class="brands__fill span-3" aria-hidden="true"></li>',
    '<div class="catalog-grid__fill" aria-hidden="true"></div>', '<li class="producto__more-fill" aria-hidden="true"></li>', '<li class="producto__chip-fill" aria-hidden="true"></li>',
    '<span class="pager__fill" aria-hidden="true"></span>'];
  assert.deepEqual(await check({ 'catalogo/index.html': page({}, grid(good.join(''))) }, { ids: ['U-04'] }), []);
  const bad = [
    ['<li class="grid-fill"></li>', /aria-hidden/],
    ['<li class="grid-fill" aria-hidden="false"></li>', /aria-hidden/],
    ['<li class="brands__fill" aria-hidden="true">Ver más</li>', /contenido/],
    ['<div class="catalog-grid__fill" aria-hidden="true"><span></span></div>', /contenido/],
    ['<li class="producto__more-fill" aria-hidden="true" tabindex="0"></li>', /foco/],
    ['<a class="producto__chip-fill" aria-hidden="true" href="/catalogo/"></a>', /foco/],
    // El lugar vacío de «Anterior» o «Siguiente» en el paginador.
    ['<span class="pager__fill"></span>', /aria-hidden/],
  ];
  for (const [fill, expected] of bad) {
    const problems = await check({ 'catalogo/index.html': page({}, grid(fill)) }, { ids: ['U-04'] });
    assert.equal(problems.length, 1, fill);
    assert.match(problems[0].message, expected, fill);
    assert.equal(problems[0].file, 'catalogo/index.html');
  }
});

test('U-11: la dirección en dos partes pasa; entera, partida en otro punto o distinta de la del enlace falla', async () => {
  const good = [
    `<a href="mailto:${ADDRESS}">${EMAIL}</a>`,
    `<a class="data__value" href="mailto:${ADDRESS}?subject=Cotizaci%C3%B3n&amp;body=Hola"><svg class="icon" width="20" height="20"></svg>${EMAIL}</a>`,
    // Una acción que no muestra la dirección no entra en la regla.
    `<a class="action" href="mailto:${ADDRESS}?subject=Hola"><span>Escribir por correo</span></a>`,
  ];
  assert.deepEqual(await check({ 'contacto/index.html': page({}, good.join('')) }, { ids: ['U-11'] }), []);
  // La barra de servicio de la cabecera imprime la dirección en un solo renglón: queda fuera de la regla.
  const inHeader = page().replace('<li class="utility__item">Puebla, México</li>', `<li class="utility__item"><a href="mailto:${ADDRESS}">${ADDRESS}</a></li>`);
  assert.match(inHeader, /<header[\s\S]*mailto:[\s\S]*<\/header>/);
  assert.deepEqual(await check({ 'contacto/index.html': inHeader }, { ids: ['U-11'] }), []);
  const bad = [
    `<a href="mailto:${ADDRESS}">${ADDRESS}</a>`,
    `<a href="mailto:${ADDRESS}"><span class="email">${ADDRESS}</span></a>`,
    '<a href="mailto:ventas.puebla@sercomactive.com"><span class="email"><span class="email__part">ventas.puebla@sercom</span><wbr><span class="email__part">active.com</span></span></a>',
    '<a href="mailto:ventas.puebla@sercomactive.com"><span class="email"><span class="email__part">ventas.puebla@</span><span class="email__part">sercomactive.com</span></span></a>',
    '<a href="mailto:ventas.puebla@sercomactive.com"><span class="email"><span class="email__part">ventas.</span><wbr><span class="email__part">puebla@</span><wbr><span class="email__part">sercomactive.com</span></span></a>',
    `<a href="mailto:otra@sercomactive.com">${EMAIL}</a>`,
  ];
  for (const link of bad) {
    const problems = await check({ 'contacto/index.html': page({}, link) }, { ids: ['U-11'] });
    assert.equal(problems.length, 1, link);
    assert.match(problems[0].message, /dos partes/, link);
  }
});

test('F-3: la ruta con diagonales ocultas al final de cada elemento pasa; escritas como texto, visibles para el lector o mal puestas falla', async () => {
  const good = {
    'catalogo/index.html': page({}, crumbs([crumb('Inicio', '/'), crumbHere('Catálogo')])),
    'productos/respirador/index.html': page({}, crumbs([crumb('Inicio', '/'), crumb('Catálogo', '/catalogo/'), crumb('Protección respiratoria', '/categorias/respiratoria/'), crumbHere('Respirador N95/KN95 de ejemplo')])),
    // Una página sin ruta (la portada) no tiene nada que revisar.
    'contacto/index.html': page(),
  };
  assert.deepEqual(await check(good, { ids: ['F-3'] }), []);
  const here = crumbHere('Catálogo');
  const bad = [
    [crumbs(['<li class="crumbs__item"><a class="crumbs__link" href="/">Inicio</a></li>', here]), /0 diagonales/],
    [crumbs(['<li class="crumbs__item"><a class="crumbs__link" href="/">Inicio</a> / </li>', here]), /como texto/],
    [crumbs(['<li class="crumbs__item"><a class="crumbs__link" href="/">Inicio</a></li> / ', here]), /como texto/],
    [crumbs(['<li class="crumbs__item"><a class="crumbs__link" href="/">Inicio</a><span class="crumbs__sep">/</span></li>', here]), /aria-hidden/],
    [crumbs(['<li class="crumbs__item"><span class="crumbs__sep" aria-hidden="true">/</span><a class="crumbs__link" href="/">Inicio</a></li>', here]), /al final/],
    [crumbs(['<li class="crumbs__item"><a class="crumbs__link" href="/">Inicio</a><span class="crumbs__sep" aria-hidden="true">›</span></li>', here]), /no es una diagonal/],
    [crumbs([crumb('Inicio', '/'), '<li class="crumbs__item"><span aria-current="page">Catálogo</span><span class="crumbs__sep" aria-hidden="true">/</span></li>']), /último y lleva una diagonal/],
    [crumbs([crumb('Inicio', '/'), '<li class="crumbs__item"><span>Catálogo</span></li>']), /no marca la página actual/],
    [crumbs([crumb('Inicio', '/').replace('<a class', '<a aria-current="page" class'), here]), /no es el último/],
    [crumbs([here]), /1 elementos/],
  ];
  for (const [trail, expected] of bad) {
    const problems = await check({ 'catalogo/index.html': page({}, trail) }, { ids: ['F-3'] });
    assert.ok(problems.length >= 1, trail);
    assert.ok(problems.some(problem => expected.test(problem.message)), `${trail}\n${problems.map(problem => problem.message).join('\n')}`);
  }
});

test('F-9a: en la página de una marca solo su celda lleva aria-current y el cuadro; en otra página, ninguna', async () => {
  const cells = (ansell = brandCell('/marcas/ansell/', 'Ansell', ' aria-current="page"', BRAND_MARK), other = brandCell('/marcas/3m/', '3M')) => brandCells([ansell, other]);
  const good = {
    'marcas/ansell/index.html': page({}, cells()),
    // El índice de marcas y la portada listan las marcas sin señalar ninguna.
    'marcas/index.html': page({}, brandCells([brandCell('/marcas/ansell/', 'Ansell'), brandCell('/marcas/3m/', '3M')])),
    // Una página de marca con productos no lleva las celdas: no hay nada que revisar.
    'marcas/3m/index.html': page(),
  };
  assert.deepEqual(await check(good, { ids: ['F-9a'] }), []);
  const bad = [
    [cells(brandCell('/marcas/ansell/', 'Ansell', '', BRAND_MARK)), /no lleva aria-current="page"/],
    [cells(brandCell('/marcas/ansell/', 'Ansell', ' aria-current="true"', BRAND_MARK)), /no lleva aria-current="page"/],
    [cells(brandCell('/marcas/ansell/', 'Ansell', ' aria-current="page"')), /no empieza con el cuadro/],
    [cells(brandCell('/marcas/ansell/', 'Ansell', ' aria-current="page"', '<span class="brand__mark"></span>')), /aria-hidden/],
    [cells(undefined, brandCell('/marcas/3m/', '3M', ' aria-current="page"')), /«3M» lleva aria-current/],
    [cells(undefined, brandCell('/marcas/3m/', '3M', '', BRAND_MARK)), /«3M» lleva el cuadro/],
    [brandCells([brandCell('/marcas/3m/', '3M')]), /0 celdas de marca llevan a esta página/],
    [`${cells()}<p>${BRAND_MARK}</p>`, /fuera de una celda/],
  ];
  for (const [body, expected] of bad) {
    const problems = await check({ 'marcas/ansell/index.html': page({}, body) }, { ids: ['F-9a'] });
    assert.ok(problems.some(problem => expected.test(problem.message)), `${body}\n${problems.map(problem => problem.message).join('\n')}`);
  }
  // Fuera de la página de la marca, la celda marcada falla.
  const elsewhere = await check({ 'marcas/index.html': page({}, cells()) }, { ids: ['F-9a'] });
  assert.equal(elsewhere.length, 2);
  assert.deepEqual(elsewhere.map(problem => problem.file), ['marcas/index.html', 'marcas/index.html']);
});

test('F-9b: en el pie solo el enlace a la página actual lleva aria-current y el cuadro', async () => {
  const good = {
    'index.html': withFooter('/', '<h1>Portada</h1>'),
    'contacto/index.html': withFooter('/contacto/', '<h1>Contacto</h1>'),
    'privacidad/index.html': withFooter('/privacidad/', '<h1>Privacidad</h1>'),
    '404.html': withFooter('/404.html', '<h1>No encontramos esta página</h1>'),
  };
  assert.deepEqual(await check(good, { ids: ['F-9b'] }), []);
  const base = { 'index.html': withFooter('/', '<h1>Portada</h1>') };
  const bad = [
    [html => html.replace(' aria-current="page"', ''), /no lleva aria-current="page"/],
    [html => html.replace(FOOTER_MARK, ''), /no empieza con el cuadro/],
    [html => html.replace(FOOTER_MARK, '<span class="footer__mark"></span>'), /aria-hidden/],
    [html => html.replace('<a href="/marcas/">', '<a href="/marcas/" aria-current="page">'), /«Marcas» lleva aria-current/],
    [html => html.replace('<a href="/marcas/">', `<a href="/marcas/">${FOOTER_MARK}`), /«Marcas» lleva el cuadro/],
    [html => html.replace('</ul>', `</ul><p>${FOOTER_MARK}</p>`), /fuera de un enlace/],
  ];
  for (const [change, expected] of bad) {
    const problems = await check({ ...base, 'contacto/index.html': withFooter('/contacto/', '<h1>Contacto</h1>', change) }, { ids: ['F-9b'] });
    assert.ok(problems.length >= 1 && problems.every(problem => problem.file === 'contacto/index.html'), String(change));
    assert.ok(problems.some(problem => expected.test(problem.message)), `${change}\n${problems.map(problem => problem.message).join('\n')}`);
  }
  // Una página sin el pie del sitio falla: todas lo llevan.
  const without = await check({ ...base, 'contacto/index.html': page().replace(EMPTY_FOOTER, '') }, { ids: ['F-9b'] });
  assert.deepEqual(without.map(problem => problem.message), ['la página no tiene el pie del sitio (<footer class="site-footer">)']);
});

// ---------------------------------------------------------------------------------------------------
// V-03: título largo de la ficha y su fila de ruta
// ---------------------------------------------------------------------------------------------------

const NAME_90 = 'Guante de ejemplo de nitrilo con recubrimiento de palma y puño tejido para piezas grasosas';
const NAME_50 = 'Guante de ejemplo de nitrilo con recubrimiento de p';
/** Ficha como la escribe productos/[id].astro: fila de ruta y, en la sección .producto, el H1 del nombre. */
const ficha = (name, { title = '', crumbs = '' } = {}) => `<div class="producto__crumbs cell"${crumbs}><nav class="crumbs label" aria-label="Ruta de navegación"><ol class="crumbs__list">`
  + `<li class="crumbs__item"><a class="crumbs__link" href="/">Inicio</a><span class="crumbs__sep" aria-hidden="true">/</span></li><li class="crumbs__item"><span aria-current="page">${name}</span></li></ol></nav></div>`
  + `<section class="producto grid12" aria-labelledby="titulo"><div class="producto__head cell"><h1 class="producto__title t-title" id="titulo"${title}>${name}</h1></div></section>`;

test('V-03: el título y la ruta llevan data-long juntos, solo con un nombre de más de 50 caracteres', async () => {
  assert.equal([...NAME_90].length, 90);
  assert.equal([...NAME_50.slice(0, 50)].length, 50);
  const good = [
    ficha(NAME_90, { title: ' data-long', crumbs: ' data-long' }),
    ficha(NAME_90, { title: ' data-long=""', crumbs: ' data-long=""' }),
    ficha(NAME_50.slice(0, 50)),
    ficha('Guante recubierto de ejemplo'),
  ];
  for (const body of good) assert.deepEqual(await check({ 'productos/x/index.html': page({}, body) }, { ids: ['V-03'] }), [], body);
  // Un producto retirado no baja su título; una página sin ficha no tiene nada que revisar.
  const retired = `<div class="producto__crumbs cell"></div><section class="retirado"><h1 class="producto__title t-title">${NAME_90} (producto retirado)</h1></section>`;
  assert.deepEqual(await check({ 'productos/r/index.html': page({}, retired), 'contacto/index.html': page() }, { ids: ['V-03'] }), []);
});

test('V-03: un nombre largo sin data-long, uno corto con data-long o la ruta sin la marca del título fallan', async () => {
  const bad = [
    [ficha(NAME_90), /pasa de 50 caracteres y no lleva data-long/],
    [ficha(NAME_90, { crumbs: ' data-long' }), /pasa de 50 caracteres y no lleva data-long/],
    [ficha(NAME_50.slice(0, 50), { title: ' data-long', crumbs: ' data-long' }), /no pasa de 50 caracteres y lleva data-long/],
    // Lo que escribía la ficha antes de la ronda 2: el título marcado y la ruta sin marcar (se partía en dos renglones).
    [ficha(NAME_90, { title: ' data-long' }), /la fila de ruta no lleva data-long/],
    [ficha('Guante recubierto de ejemplo', { crumbs: ' data-long' }), /la fila de ruta lleva data-long/],
  ];
  for (const [body, message] of bad) {
    const problems = await check({ 'productos/x/index.html': page({}, body) }, { ids: ['V-03'] });
    assert.ok(problems.some(problem => message.test(problem.message)), `${body}\n${JSON.stringify(problems)}`);
    assert.equal(problems[0].file, 'productos/x/index.html');
  }
});

// ---------------------------------------------------------------------------------------------------
// V-06: separador de la línea marca · código de las tarjetas
// ---------------------------------------------------------------------------------------------------

test('el lector conserva el espacio de no separación y el texto que solo es espacio, en su lugar del contenido', () => {
  const { root } = parseHtml('<p>Marca&nbsp;<b>·</b> <i>C-1</i>&#160;<u>x</u> <s>y</s></p>');
  const [p] = root.children;
  assert.deepEqual(p.content.map(part => (typeof part === 'string' ? part : `<${part.name}>`)), ['Marca ', '<b>', ' ', '<i>', ' ', '<u>', ' ', '<s>']);
  // El texto directo y la lectura de textOf no cambian: el espacio suelto no cuenta como texto.
  assert.deepEqual(p.text, ['Marca ']);
  assert.equal(textOf(p), 'Marca · C-1 x y');
});

/** Tarjeta de producto como la escribe ProductCard; `meta` es el contenido de su línea marca · código. */
const META_GOOD = 'Marca de ejemplo<span class="sep" aria-hidden="true">&nbsp;·</span> <span class="t-code">EJ-1001</span>';
const card = (meta = META_GOOD, { name = 'Guante de ejemplo', sheet, quote } = {}) => '<article class="product span-3"><div class="product__body">'
  + `<h3 class="product__name t-h3">${name}</h3><p class="product__meta t-small">${meta}</p></div><div class="product__actions">`
  + `<a class="product__action product__action--sheet" href="/productos/guante/"${sheet === undefined ? ` aria-label="Ver ficha: ${name}"` : sheet}><span>Ver ficha<span class="vh">: ${name}</span></span><svg class="icon icon--18" width="18" height="18" aria-hidden="true"></svg></a>`
  + `<a class="product__action product__action--quote" href="https://wa.me/5212214002219"${quote === undefined ? ` aria-label="Cotizar: ${name}"` : quote}><span>Cotizar<span class="vh">: ${name}</span></span><svg class="icon icon--18" width="18" height="18" aria-hidden="true"></svg></a></div></article>`;

test('V-06: el separador unido a la marca con un espacio de no separación pasa, dentro o fuera de su elemento', async () => {
  const good = [
    META_GOOD,
    'Marca de ejemplo&nbsp;<span class="sep" aria-hidden="true">·</span> <span class="t-code">EJ-1001</span>',
    'Marca de ejemplo&#160;<span class="sep" aria-hidden="true">·</span> <span class="t-code">EJ-1001</span>',
    'Marca de ejemplo <span class="sep" aria-hidden="true">·</span>\n<span class="t-code">EJ-1001</span>',
  ];
  assert.deepEqual(await check({ 'catalogo/index.html': page({}, good.map(meta => card(meta)).join('')) }, { ids: ['V-06'] }), []);
  // Una página sin tarjetas no tiene nada que revisar.
  assert.deepEqual(await check({ 'contacto/index.html': page() }, { ids: ['V-06'] }), []);
});

test('V-06: un separador precedido por un espacio normal, por ninguno o por un salto de renglón falla', async () => {
  const bad = [
    // Lo que escribía ProductCard: el renglón podía empezar con «·».
    'Marca de ejemplo <span class="sep" aria-hidden="true">·</span> <span class="t-code">EJ-1001</span>',
    'Marca de ejemplo<span class="sep" aria-hidden="true">·</span> <span class="t-code">EJ-1001</span>',
    'Marca de ejemplo\n<span class="sep" aria-hidden="true">&nbsp;·</span> <span class="t-code">EJ-1001</span>',
    'Marca de ejemplo <span class="sep" aria-hidden="true">&nbsp;·</span> <span class="t-code">EJ-1001</span>',
    '<b>Marca de ejemplo</b> <span class="sep" aria-hidden="true">&nbsp;·</span> <span class="t-code">EJ-1001</span>',
    'Marca de ejemplo&nbsp;<span class="sep" aria-hidden="true"> ·</span> <span class="t-code">EJ-1001</span>',
  ];
  for (const meta of bad) {
    const problems = await check({ 'catalogo/index.html': page({}, card(meta)) }, { ids: ['V-06'] });
    assert.equal(problems.length, 1, meta);
    assert.match(problems[0].message, /espacio de no separación/, meta);
    assert.equal(problems[0].file, 'catalogo/index.html');
  }
});

// ---------------------------------------------------------------------------------------------------
// A-02: nombres accesibles sin espacios sueltos
// ---------------------------------------------------------------------------------------------------

/** Fila de la barra lateral del catálogo como la escribe CatalogNavList; `label` es su atributo aria-label completo. */
const navRow = (name, count, label = ` aria-label="${name}, ${count} ${count === 1 ? 'producto' : 'productos'}"`) => `<li><a class="catalog-nav__link" href="/categorias/manos/"${label}>`
  + `<span class="catalog-nav__name">${name}</span>${count ? `<span class="catalog-nav__count"><span aria-hidden="true">${count}</span><span class="vh">, ${count} ${count === 1 ? 'producto' : 'productos'}</span></span>` : ''}</a></li>`;

test('A-02a: un nombre que empieza con el texto visible pasa, sin importar mayúsculas, espacios ni lo oculto', async () => {
  const good = [
    card(),
    `<ul class="catalog-nav__list">${navRow('Protección de manos', 1)}</ul>`,
    '<a href="/catalogo/" aria-label="ver   FICHA: Guante"><span>Ver ficha</span></a>',
    // Sin texto visible (solo un icono) el nombre puede ser cualquiera.
    '<a href="https://wa.me/5212214002219" aria-label="WhatsApp"><svg class="icon" width="20" height="20" aria-hidden="true"></svg></a>',
    '<button type="button" aria-label="Cerrar el menú">Cerrar</button>',
    `<a href="mailto:${ADDRESS}" aria-label="${ADDRESS}">${EMAIL}</a>`,
  ];
  assert.deepEqual(await check({ 'catalogo/index.html': page({}, good.join('')) }, { ids: ['A-02a'] }), []);
});

test('A-02a: un nombre que no empieza con el texto visible falla', async () => {
  const bad = [
    card(META_GOOD, { sheet: ' aria-label="Ficha: Guante de ejemplo"' }),
    '<a href="/catalogo/" aria-label="Guante: Ver ficha"><span>Ver ficha</span><span class="vh">: Guante</span></a>',
    '<button type="button" aria-label="Abrir">Menú</button>',
    `<a href="mailto:${ADDRESS}" aria-label="Correo">${EMAIL}</a>`,
  ];
  for (const html of bad) {
    const problems = await check({ 'catalogo/index.html': page({}, html) }, { ids: ['A-02a'] });
    assert.equal(problems.length, 1, html);
    assert.match(problems[0].message, /empieza con las palabras que se ven/, html);
  }
});

test('A-02b: un enlace de correo que muestra la dirección y se llama con ella pasa; la acción «Escribir por correo» y la cabecera no entran', async () => {
  const good = [
    `<a href="mailto:${ADDRESS}" aria-label="${ADDRESS}"><svg class="icon icon--16" width="16" height="16" aria-hidden="true"></svg>${EMAIL}</a>`,
    `<a class="data__link" href="mailto:${ADDRESS}?subject=Cotizaci%C3%B3n&amp;body=Hola" aria-label="${ADDRESS}">${EMAIL}<svg class="icon" width="20" height="20" aria-hidden="true"></svg></a>`,
    `<a class="action" href="mailto:${ADDRESS}?subject=Hola"><span>Escribir por correo</span></a>`,
  ];
  assert.deepEqual(await check({ 'contacto/index.html': page({}, good.join('')) }, { ids: ['A-02b'] }), []);
  const inHeader = page().replace('<li class="utility__item">Puebla, México</li>', `<li class="utility__item"><a href="mailto:${ADDRESS}">${ADDRESS}</a></li>`);
  assert.deepEqual(await check({ 'contacto/index.html': inHeader }, { ids: ['A-02b'] }), []);
});

test('A-02b: un enlace de correo que muestra la dirección sin aria-label, o con otro, falla', async () => {
  const bad = [
    [`<a href="mailto:${ADDRESS}">${EMAIL}</a>`, /no tiene aria-label/],
    [`<a href="mailto:${ADDRESS}?subject=Hola">${EMAIL}</a>`, /no tiene aria-label/],
    [`<a href="mailto:${ADDRESS}" aria-label="ventas.puebla@ sercomactive.com">${EMAIL}</a>`, /se llama «ventas\.puebla@ sercomactive\.com»/],
    [`<a href="mailto:${ADDRESS}" aria-label="Escribir a ${ADDRESS}">${EMAIL}</a>`, /se llama/],
  ];
  for (const [html, expected] of bad) {
    const problems = await check({ 'contacto/index.html': page({}, html) }, { ids: ['A-02b'] });
    assert.equal(problems.length, 1, html);
    assert.match(problems[0].message, expected, html);
  }
});

test('A-02c: las acciones de la tarjeta y las filas con productos con su nombre completo pasan; una fila sin productos no lo necesita', async () => {
  const good = card() + card(META_GOOD, { name: 'Lente de seguridad' })
    + `<ul class="catalog-nav__list">${navRow('Protección de manos', 1)}${navRow('Protección de cabeza', 12)}${navRow('Soldadura', 0, '')}</ul>`;
  assert.deepEqual(await check({ 'catalogo/index.html': page({}, good) }, { ids: ['A-02c'] }), []);
});

test('A-02c: una fila con 1,000 productos o más lleva la coma de los miles en la cifra y en su nombre', async () => {
  const row = (shown, label) => `<ul class="catalog-nav__list"><li><a class="catalog-nav__link" href="/marcas/msa/" aria-label="${label}">`
    + `<span class="catalog-nav__name">MSA</span><span class="catalog-nav__count"><span aria-hidden="true">${shown}</span><span class="vh">, 1,996 productos</span></span></a></li></ul>`;
  assert.deepEqual(await check({ 'catalogo/index.html': page({}, row('1,996', 'MSA, 1,996 productos')) }, { ids: ['A-02c'] }), []);
  const wrong = await check({ 'catalogo/index.html': page({}, row('1,996', 'MSA, 1996 productos')) }, { ids: ['A-02c'] });
  assert.equal(wrong.length, 1);
  assert.match(wrong[0].message, /debe llamarse «MSA, 1,996 productos»/);
});

test('A-02c: una acción o una fila sin nombre, o con otro, falla', async () => {
  const bad = [
    [card(META_GOOD, { sheet: '' }), /no tiene aria-label: debe llamarse «Ver ficha: Guante de ejemplo»/],
    [card(META_GOOD, { quote: ' aria-label="Cotizar"' }), /se llama «Cotizar»: debe llamarse «Cotizar: Guante de ejemplo»/],
    [card(META_GOOD, { sheet: ' aria-label="Ver ficha: Otro guante"' }), /debe llamarse «Ver ficha: Guante de ejemplo»/],
    [`<ul>${navRow('Protección de manos', 1, '')}</ul>`, /no tiene aria-label: debe llamarse «Protección de manos, 1 producto»/],
    [`<ul>${navRow('Protección de manos', 3, ' aria-label="Protección de manos, 3 producto"')}</ul>`, /debe llamarse «Protección de manos, 3 productos»/],
    [`<ul>${navRow('Protección de manos', 1, ' aria-label="Protección de manos , 1 producto"')}</ul>`, /se llama «Protección de manos , 1 producto»/],
  ];
  for (const [html, expected] of bad) {
    const problems = await check({ 'catalogo/index.html': page({}, html) }, { ids: ['A-02c'] });
    assert.equal(problems.length, 1, html);
    assert.match(problems[0].message, expected, html);
  }
});

// ---------------------------------------------------------------------------------------------------
// A-06: tamaño de los iconos sin la hoja de estilo
// ---------------------------------------------------------------------------------------------------

test('A-06: los iconos con width y height numéricos pasan; un SVG que no es icono no entra', async () => {
  const good = [
    '<svg class="icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"></svg>',
    '<svg class="icon icon--18" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"></svg>',
    '<svg class="icon icon--28 icon--art" viewBox="0 0 24 24" width="28" height="28" role="img" aria-label="Guantes"></svg>',
    '<svg class="icon" width="17.5" height="17.5"></svg>',
    // El dibujo de una placa o un logotipo no es un icono del kit.
    '<svg viewBox="0 0 10 10"></svg>',
  ];
  assert.deepEqual(await check({ 'catalogo/index.html': page({}, good.join('')) }, { ids: ['A-06'] }), []);
});

test('A-06: un icono sin width o sin height, o con un valor que no es un número de píxeles, falla', async () => {
  const bad = [
    ['<svg class="icon" viewBox="0 0 24 24"></svg>', /width numérico ni height numérico/],
    ['<svg class="icon icon--16" width="16"></svg>', /no lleva height numérico/],
    ['<svg class="icon" height="20"></svg>', /no lleva width numérico/],
    ['<svg class="icon" width="100%" height="20"></svg>', /no lleva width numérico/],
    ['<svg class="icon" width="1em" height="1em"></svg>', /width numérico ni height numérico/],
    ['<svg class="icon" width="0" height="20"></svg>', /no lleva width numérico/],
  ];
  for (const [html, expected] of bad) {
    const problems = await check({ 'catalogo/index.html': page({}, `<p>${html}</p>`) }, { ids: ['A-06'] });
    assert.equal(problems.length, 1, html);
    assert.match(problems[0].message, expected, html);
    assert.match(problems[0].message, /dentro de <p>/, html);
  }
});

// ---------------------------------------------------------------------------------------------------
// Línea de comandos
// ---------------------------------------------------------------------------------------------------

test('la línea de comandos termina con 1 si hay problemas, 0 si no y 2 si la carpeta no tiene páginas', async () => {
  const good = await makeTree({ 'index.html': page({ marks: { logo: 'page' } }), '_astro/sitio.css': STYLE });
  const bad = await makeTree({ 'index.html': page({ marks: { logo: 'page' } }), '_astro/sitio.css': '.nav{display:flex}' });
  const empty = await makeTree({ 'robots.txt': 'User-agent: *\n' });
  try {
    const run = (...args) => spawnSync(process.execPath, ['scripts/check-markup.mjs', ...args], { cwd: ROOT, encoding: 'utf8' });
    const ok = run(good, '--preview');
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /0 problemas/);
    const fail = run(bad, '--preview');
    assert.equal(fail.status, 1);
    assert.match(fail.stdout, /FAIL {2}U-07 {2}_astro\/sitio\.css/);
    assert.equal(run(empty).status, 2);
    assert.equal(run(good, '--otra').status, 2);
  } finally {
    await Promise.all([good, bad, empty].map(removeTree));
  }
});

// ---------------------------------------------------------------------------------------------------
// R-PAGINA-01: listados por páginas
// ---------------------------------------------------------------------------------------------------

// Un listado sintético: la retícula con `cards` tarjetas y, con `pager`, el paginador como lo imprime Pager.astro.
const gridOf = cards => `<ul class="catalog-grid__list">${'<li class="catalog-grid__item"><article class="product"><h3>Producto</h3></article></li>'.repeat(cards)}<li class="catalog-grid__fill" aria-hidden="true"></li></ul>`;
const pageHref = (base, n) => (n === 1 ? base : `${base}pagina/${n}/`);
// La frase del paginador, escrita aquí aparte de pagerSentence: «Página 2 de 3 · productos 49 a 96 de 97».
const statusOf = (current, count, total) => {
  const first = (current - 1) * 48 + 1;
  const last = Math.min(current * 48, total);
  return `Página ${current} de ${count} · ${first === last ? `producto ${first}` : `productos ${first} a ${last}`} de ${total}`;
};
/**
 * El paginador de la página `current` de `count`, con todos los números (o los de `numbers`). La frase es la de un
 * listado de `total` productos (por omisión, 48 en cada página y 1 en la última).
 */
function pagerOf(base, current, count, { numbers, prev = pageHref(base, current - 1), next = pageHref(base, current + 1), total = (count - 1) * 48 + 1, status = statusOf(current, count, total) } = {}) {
  const list = (numbers ?? Array.from({ length: count }, (_, index) => index + 1)).map(n => (n === 'gap' ? '<li class="pager__gap" aria-hidden="true">…</li>'
    : n === current ? `<li><span class="pager__number pager__number--current" aria-current="page"><span class="vh">Página </span>${n}</span></li>`
      : `<li><a class="pager__number" href="${pageHref(base, n)}"><span class="vh">Página </span>${n}</a></li>`)).join('');
  return '<nav class="pager" aria-label="Páginas de Protección de manos">'
    + (current > 1 ? `<a class="pager__step pager__step--prev cell-link" href="${prev}" rel="prev"><span>Anterior</span></a>` : '<span class="pager__fill" aria-hidden="true"></span>')
    + `<div class="pager__main"><p class="pager__status t-small">${status}</p><ol class="pager__list">${list}</ol></div>`
    + (current < count ? `<a class="pager__step pager__step--next cell-link" href="${next}" rel="next"><span>Siguiente</span></a>` : '<span class="pager__fill" aria-hidden="true"></span>')
    + '</nav>';
}
const MANOS = '/categorias/manos/';
const fileOf = (base, n) => `${pageHref(base, n).slice(1)}index.html`;
/**
 * Una página del listado. Desde la página 2 (un paginador con «Anterior»), el bloque de título dice la frase del
 * paginador, como PageHeader con `lead`; con `head`, otra frase (o ninguna, con `null`).
 */
const listingPage = (cards, pager = '', { head = pager.includes('rel="prev"') ? pager.match(/<p class="pager__status[^>]*>([^<]*)<\/p>/)?.[1] ?? null : null } = {}) => page({}, '<section class="page-head grid12" aria-labelledby="titulo"><div class="page-head__main cell span-8"><h1 class="page-head__title t-title" id="titulo">Protección de manos</h1></div>'
  + `${head === null ? '' : `<div class="page-head__side span-4"><div class="page-head__intro"><p class="t-lead">${head}</p></div></div>`}</section>`
  + `<section class="catalog-body__results">${gridOf(cards)}${pager}</section>`);
const pagerProblems = files => check(files, { ids: ['R-PAGINA-01'] });
/** Las tres páginas de un listado de 97 productos (48, 48 y 1), cada una con su paginador. */
const manosListing = () => ({
  [fileOf(MANOS, 1)]: listingPage(48, pagerOf(MANOS, 1, 3)),
  [fileOf(MANOS, 2)]: listingPage(48, pagerOf(MANOS, 2, 3)),
  [fileOf(MANOS, 3)]: listingPage(1, pagerOf(MANOS, 3, 3)),
});

test('R-PAGINA-01: la página de un listado sale de la ruta', () => {
  assert.equal(listingOf('/categorias/manos/').page, 1);
  assert.equal(listingOf('/categorias/manos/pagina/3/').page, 3);
  assert.equal(listingOf('/categorias/manos/pagina/3/').address(1), '/categorias/manos/');
  assert.equal(listingOf('/categorias/manos/pagina/3/').address(2), '/categorias/manos/pagina/2/');
  assert.equal(listingOf('/marcas/ansell/pagina/2/').address(5), '/marcas/ansell/pagina/5/');
  for (const route of ['/categorias/', '/productos/guante/', '/categorias/manos/pagina/1/', '/categorias/manos/pagina/x/', '/categorias/manos/otra/']) assert.equal(listingOf(route), null, route);
  // El catálogo es un listado sin id.
  assert.deepEqual([listingOf('/catalogo/').page, listingOf('/catalogo/').catalog, listingOf('/catalogo/?q=guante').page], [1, true, 1]);
  assert.equal(listingOf('/catalogo/pagina/7/').page, 7);
  assert.equal(listingOf('/catalogo/pagina/7/').address(1), '/catalogo/');
  assert.equal(listingOf('/catalogo/pagina/7/').address(8), '/catalogo/pagina/8/');
  assert.equal(listingOf('/categorias/manos/').catalog, false);
  for (const route of ['/catalogo/pagina/1/', '/catalogo/pagina/0/', '/catalogo/pagina/x/', '/catalogo/pagina/', '/catalogo/otra/', '/catalogo/pagina/2/otra/']) assert.equal(listingOf(route), null, route);
});

// El catálogo en páginas (/catalogo/ y /catalogo/pagina/{n}/): las mismas reglas que una categoría, y ninguna fila de su
// barra lateral se marca.
const CATALOGO = '/catalogo/';
const catalogListing = () => ({
  [fileOf(CATALOGO, 1)]: listingPage(48, pagerOf(CATALOGO, 1, 3)),
  [fileOf(CATALOGO, 2)]: listingPage(48, pagerOf(CATALOGO, 2, 3)),
  [fileOf(CATALOGO, 3)]: listingPage(1, pagerOf(CATALOGO, 3, 3)),
});

test('R-PAGINA-01: el catálogo de tres páginas con su paginador pasa; sin paginador o con una página de más o de menos falla', async () => {
  assert.deepEqual(await pagerProblems(catalogListing()), []);
  // Ya no hay excepción para /catalogo/: con más de 48 tarjetas y sin paginador, falla.
  const whole = await pagerProblems({ 'catalogo/index.html': listingPage(97) });
  assert.equal(whole.length, 1);
  assert.match(whole[0].message, /el listado lleva 97 productos y no lleva paginador: lleva 48 por página/);
  // Falta la página 2.
  const { [fileOf(CATALOGO, 2)]: _second, ...withoutSecond } = catalogListing();
  const missing = await pagerProblems(withoutSecond);
  assert.ok(missing.some(problem => /al listado \/catalogo\/ le falta en la compilación la página 2/.test(problem.message)), missing.map(problem => problem.message).join(' | '));
  // La página 1 sin paginador.
  const noPager = await pagerProblems({ ...catalogListing(), [fileOf(CATALOGO, 1)]: listingPage(48) });
  assert.equal(noPager.length, 1);
  assert.match(noPager[0].message, /la página 1 de un listado no lleva el paginador/);
  // Un número que lleva a otra parte.
  const wrong = await pagerProblems({ ...catalogListing(), [fileOf(CATALOGO, 2)]: listingPage(48, pagerOf(CATALOGO, 2, 3).replace('href="/catalogo/pagina/3/"', 'href="/catalogo/?pagina=3"')) });
  assert.ok(wrong.some(problem => /el número 3 del paginador lleva a \/catalogo\/\?pagina=3 y no a \/catalogo\/pagina\/3\//.test(problem.message)), wrong.map(problem => problem.message).join(' | '));
});

test('R-PAGINA-01: en el catálogo ninguna fila de la barra lateral se marca', async () => {
  const side = mark => '<aside class="catalog-nav"><ul class="catalog-nav__list">'
    + `<li><a class="catalog-nav__link" href="/categorias/manos/"${mark ? ` aria-current="${mark}"` : ''}><span class="catalog-nav__name">Protección de manos</span></a></li></ul></aside>`;
  const withSide = (html, mark) => html.replace('<section class="catalog-body__results">', `${side(mark)}<section class="catalog-body__results">`);
  assert.deepEqual(await pagerProblems(Object.fromEntries(Object.entries(catalogListing()).map(([file, html]) => [file, withSide(html)]))), []);
  for (const mark of ['page', 'true']) {
    const problems = await pagerProblems({ ...catalogListing(), [fileOf(CATALOGO, 2)]: withSide(listingPage(48, pagerOf(CATALOGO, 2, 3)), mark) });
    assert.equal(problems.length, 1, mark);
    assert.match(problems[0].message, /la fila de la barra lateral que lleva a \/categorias\/manos\/ lleva aria-current en una página del catálogo/);
  }
});

test('R-PAGINA-01: un listado de tres páginas con su paginador pasa; uno de una página, sin paginador, también', async () => {
  // 97 productos: 48, 48 y 1.
  const files = {
    [fileOf(MANOS, 1)]: listingPage(48, pagerOf(MANOS, 1, 3)),
    [fileOf(MANOS, 2)]: listingPage(48, pagerOf(MANOS, 2, 3)),
    [fileOf(MANOS, 3)]: listingPage(1, pagerOf(MANOS, 3, 3)),
    'marcas/ansell/index.html': listingPage(48),
    // El catálogo de una sola página (48 productos o menos), sin paginador.
    'catalogo/index.html': listingPage(46),
  };
  assert.deepEqual(await pagerProblems(files), []);
  // Con más de siete páginas, con «…» (en la página 5; las demás muestran todos los números).
  const many = Object.fromEntries(Array.from({ length: 11 }, (_, index) => index + 1).map(n => [fileOf(MANOS, n), listingPage(n === 11 ? 1 : 48, pagerOf(MANOS, n, 11, n === 5 ? { numbers: [1, 'gap', 3, 4, 5, 6, 7, 'gap', 11] } : {}))]));
  assert.deepEqual(await pagerProblems(many), []);
});

test('R-PAGINA-01: un paginador que no corresponde a la ruta, o una retícula de otro tamaño, falla', async () => {
  const cases = [
    // El número actual no es el de la ruta.
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3)
      .replace('<span class="pager__number pager__number--current" aria-current="page"><span class="vh">Página </span>2</span>', '<a class="pager__number" href="/categorias/manos/pagina/2/"><span class="vh">Página </span>2</a>')
      .replace('<a class="pager__number" href="/categorias/manos/pagina/3/"><span class="vh">Página </span>3</a>', '<span class="pager__number pager__number--current" aria-current="page"><span class="vh">Página </span>3</span>')), /número actual del paginador es 3 y la ruta es la página 2/],
    // Dos números actuales.
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3).replace('<a class="pager__number" href="/categorias/manos/">', '<a class="pager__number" href="/categorias/manos/" aria-current="page">')), /marca 2 números/, 2],
    // «Anterior» de la página 2 a /pagina/1/.
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3, { prev: '/categorias/manos/pagina/1/' })), /«Anterior» lleva a \/categorias\/manos\/pagina\/1\//],
    // «Anterior» en la página 1.
    [fileOf(MANOS, 1), listingPage(48, pagerOf(MANOS, 1, 3).replace('<span class="pager__fill" aria-hidden="true"></span>', '<a class="pager__step" href="/categorias/manos/" rel="prev">Anterior</a>')), /página 1 de 3 lleva «Anterior»/],
    // «Siguiente» en la última.
    [fileOf(MANOS, 3), listingPage(1, pagerOf(MANOS, 3, 3).replace(/<span class="pager__fill" aria-hidden="true"><\/span><\/nav>$/, '<a href="/categorias/manos/pagina/4/" rel="next">Siguiente</a></nav>')), /página 3 de 3 lleva «Siguiente»/],
    // Sin «Siguiente» antes de la última.
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3).replace(/<a class="pager__step pager__step--next[^]*?<\/a>/, '<span class="pager__fill" aria-hidden="true"></span>')), /lleva 0 enlaces «Siguiente»/],
    // «Siguiente» a otra página.
    [fileOf(MANOS, 1), listingPage(48, pagerOf(MANOS, 1, 3, { next: '/categorias/manos/pagina/3/' })), /«Siguiente» lleva a \/categorias\/manos\/pagina\/3\/ y no a \/categorias\/manos\/pagina\/2\//],
    // Un número que lleva a otra página.
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3).replace('href="/categorias/manos/pagina/3/"><span class="vh">', 'href="/categorias/manos/pagina/2/"><span class="vh">')), /número 3 del paginador lleva a \/categorias\/manos\/pagina\/2\//],
    // Retícula: 47 en una página que no es la última, 49 en la última, 0 en la última.
    [fileOf(MANOS, 1), listingPage(47, pagerOf(MANOS, 1, 3)), /lleva 47 productos; cada página menos la última lleva 48/],
    [fileOf(MANOS, 3), listingPage(49, pagerOf(MANOS, 3, 3)), /la última página lleva 49 productos/],
    [fileOf(MANOS, 3), listingPage(0, pagerOf(MANOS, 3, 3)), /la última página lleva 0 productos/],
    // Sin paginador: más de 48, o una página 2.
    ['marcas/ansell/index.html', listingPage(49), /lleva 49 productos y no lleva paginador/],
    [fileOf(MANOS, 2), listingPage(48), /la página 2 de un listado no lleva el paginador/],
    // Un paginador fuera de un listado.
    ['productos/guante/index.html', page({}, `<h1>Guante</h1>${pagerOf('/productos/guante/', 1, 2)}`), /no es de un listado/],
  ];
  // El segundo número marcado es además un enlace: dos problemas. Cada página cambiada va dentro del listado completo de
  // tres páginas: el número de páginas sale de las que hay en la compilación.
  for (const [file, html, expected, count = 1] of cases) {
    const problems = await pagerProblems({ ...manosListing(), [file]: html });
    assert.equal(problems.length, count, `${file}: ${problems.map(problem => problem.message).join(' | ')}`);
    assert.match(problems[0].message, expected, file);
    assert.equal(problems[0].file, file);
  }
});

// El número de páginas y de productos de un listado sale de la compilación: las páginas «pagina/{n}/» que hay bajo su
// dirección y la suma de sus tarjetas. Así un paginador que falta o que se queda corto se nota.
test('R-PAGINA-01: el listado se mide contra la compilación, no contra su paginador', async () => {
  const PAGE_3_LINK = '<li><a class="pager__number" href="/categorias/manos/pagina/3/"><span class="vh">Página </span>3</a></li>';
  const NEXT = /<a class="pager__step pager__step--next[^]*?<\/a>/;
  const FILL = '<span class="pager__fill" aria-hidden="true"></span>';
  const cases = [
    // La página 1 de un listado de tres páginas sin paginador: las páginas 2 y 3 no se alcanzan con enlaces.
    [fileOf(MANOS, 1), listingPage(48), [/la página 1 de un listado no lleva el paginador \(nav\.pager\): el listado tiene 3 páginas/]],
    // La página 2 de 3 se dice la última: sin «Siguiente» y sin el número 3.
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3).replace(NEXT, FILL).replace(PAGE_3_LINK, '')), [/llega a la página 2 y el listado tiene 3 páginas/, /la página 2 de 3 lleva 0 enlaces «Siguiente»/]],
    // La página 1 sin el último número.
    [fileOf(MANOS, 1), listingPage(48, pagerOf(MANOS, 1, 3).replace(PAGE_3_LINK, '')), [/llega a la página 2 y el listado tiene 3 páginas/]],
    // Un paginador que no empieza en el 1.
    [fileOf(MANOS, 3), listingPage(1, pagerOf(MANOS, 3, 3, { numbers: [2, 3] })), [/el paginador empieza en el número 2; empieza en el 1/]],
    // Una frase equivocada: la de otra página, la de otro total, o ninguna. (En la página 2 el bloque de título dice la
    // que corresponde: lo que pasa cuando repite la equivocada está en la prueba del bloque de título.)
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3, { status: 'Página 1 de 3 · productos 1 a 48 de 97' }), { head: 'Página 2 de 3 · productos 49 a 96 de 97' }), [/la frase del paginador dice «Página 1 de 3 · productos 1 a 48 de 97» y debe decir «Página 2 de 3 · productos 49 a 96 de 97»/]],
    [fileOf(MANOS, 1), listingPage(48, pagerOf(MANOS, 1, 3, { total: 98 })), [/debe decir «Página 1 de 3 · productos 1 a 48 de 97»/]],
    [fileOf(MANOS, 3), listingPage(1, pagerOf(MANOS, 3, 3).replace(/<p class="pager__status[^]*?<\/p>/, ''), { head: 'Página 3 de 3 · producto 97 de 97' }), [/la frase del paginador dice «\(sin frase\)» y debe decir «Página 3 de 3 · producto 97 de 97»/]],
    // Un paginador sin ningún número marcado.
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3).replace(' aria-current="page"', '')), [/el paginador marca 0 números con aria-current/]],
  ];
  for (const [file, html, expected] of cases) {
    const problems = await pagerProblems({ ...manosListing(), [file]: html });
    assert.equal(problems.length, expected.length, `${file}: ${problems.map(problem => problem.message).join(' | ')}`);
    expected.forEach((pattern, index) => {
      assert.match(problems[index].message, pattern, file);
      assert.equal(problems[index].file, file);
    });
  }
});

test('R-PAGINA-01: un hueco entre las páginas, un paginador en un listado de una página o «…» visible o enfocable falla', async () => {
  // Las páginas 1 y 3 sin la 2: el hueco se dice una vez, en la primera página del listado que hay.
  const hole = manosListing();
  delete hole[fileOf(MANOS, 2)];
  const holeProblems = await pagerProblems(hole);
  assert.equal(holeProblems.length, 1, holeProblems.map(problem => problem.message).join(' | '));
  assert.match(holeProblems[0].message, /al listado \/categorias\/manos\/ le falta en la compilación la página 2 \(el listado llega a la 3\)/);
  assert.equal(holeProblems[0].file, fileOf(MANOS, 1));
  // Una sola página en la compilación y un paginador de dos.
  const single = await pagerProblems({ [fileOf(MANOS, 1)]: listingPage(48, pagerOf(MANOS, 1, 2)) });
  assert.deepEqual(single.map(problem => problem.message), ['el listado tiene una sola página en la compilación y la página lleva paginador (nav.pager): un listado de una página no lo lleva']);
  // «…»: oculto a las tecnologías de apoyo y sin nada que tome el foco.
  const eleven = Object.fromEntries(Array.from({ length: 11 }, (_, index) => index + 1).map(n => [fileOf(MANOS, n), listingPage(n === 11 ? 1 : 48, pagerOf(MANOS, n, 11))]));
  const gapped = numbers => listingPage(48, pagerOf(MANOS, 5, 11, { numbers }));
  const GAPS = [1, 'gap', 3, 4, 5, 6, 7, 'gap', 11];
  assert.deepEqual(await pagerProblems({ ...eleven, [fileOf(MANOS, 5)]: gapped(GAPS) }), []);
  const cases = [
    [gapped(GAPS).replace('<li class="pager__gap" aria-hidden="true">…</li>', '<li class="pager__gap">…</li>'), /«…» del paginador \(<li\.pager__gap>\) no lleva aria-hidden="true"/],
    [gapped(GAPS).replace('<li class="pager__gap" aria-hidden="true">…</li>', '<li class="pager__gap" aria-hidden="true"><a href="/categorias/manos/pagina/2/">…</a></li>'), /«…» del paginador \(<li\.pager__gap>\) lleva <a>, que toma el foco/],
    [gapped(GAPS).replace('<li class="pager__gap" aria-hidden="true">…</li>', '<li class="pager__gap" aria-hidden="true"><span tabindex="0">…</span></li>'), /«…» del paginador \(<li\.pager__gap>\) lleva <span>, que toma el foco/],
  ];
  for (const [html, expected] of cases) {
    const problems = await pagerProblems({ ...eleven, [fileOf(MANOS, 5)]: html });
    assert.equal(problems.length, 1, problems.map(problem => problem.message).join(' | '));
    assert.match(problems[0].message, expected);
  }
});

// La barra lateral de un listado por páginas: la fila del listado (la que lleva a su página 1) marca la página en la
// página 1 (aria-current="page") y la sección en las siguientes (aria-current="true"); ninguna otra fila se marca.
test('R-PAGINA-01: la fila del listado en la barra lateral marca la página en la página 1 y la sección en las siguientes', async () => {
  const side = (marks, href = MANOS) => '<aside class="catalog-nav"><ul class="catalog-nav__list">'
    + `<li><a class="catalog-nav__link" href="${href}"${marks.manos ? ` aria-current="${marks.manos}"` : ''}><span class="catalog-nav__name">Protección de manos</span></a></li>`
    + `<li><a class="catalog-nav__link" href="/categorias/cabeza/"${marks.cabeza ? ` aria-current="${marks.cabeza}"` : ''}><span class="catalog-nav__name">Protección de cabeza</span></a></li>`
    + '</ul></aside>';
  const withSide = (html, marks, href) => html.replace('<section class="catalog-body__results">', `${side(marks, href)}<section class="catalog-body__results">`);
  const good = () => ({
    [fileOf(MANOS, 1)]: withSide(listingPage(48, pagerOf(MANOS, 1, 3)), { manos: 'page' }),
    [fileOf(MANOS, 2)]: withSide(listingPage(48, pagerOf(MANOS, 2, 3)), { manos: 'true' }),
    [fileOf(MANOS, 3)]: withSide(listingPage(1, pagerOf(MANOS, 3, 3)), { manos: 'true' }),
  });
  assert.deepEqual(await pagerProblems(good()), []);
  const cases = [
    [fileOf(MANOS, 2), withSide(listingPage(48, pagerOf(MANOS, 2, 3)), { manos: 'page' }), /la fila del listado en la barra lateral lleva aria-current="page"; en la página 2 lleva "true"/],
    [fileOf(MANOS, 1), withSide(listingPage(48, pagerOf(MANOS, 1, 3)), { manos: 'true' }), /la fila del listado en la barra lateral lleva aria-current="true"; en la página 1 lleva "page"/],
    [fileOf(MANOS, 3), withSide(listingPage(1, pagerOf(MANOS, 3, 3)), {}), /la barra lateral no marca ninguna fila con aria-current; marca la del listado \(\/categorias\/manos\/\)/],
    [fileOf(MANOS, 2), withSide(listingPage(48, pagerOf(MANOS, 2, 3)), { manos: 'true' }, '/categorias/manos/pagina/2/'), /la fila marcada de la barra lateral lleva a \/categorias\/manos\/pagina\/2\/; solo se marca la del listado, que lleva a su página 1 \(\/categorias\/manos\/\)/],
    [fileOf(MANOS, 1), withSide(listingPage(48, pagerOf(MANOS, 1, 3)), { manos: 'page', cabeza: 'true' }), /la fila marcada de la barra lateral lleva a \/categorias\/cabeza\//],
    // Las dos formas de la barra: la de celular sin la marca.
    [fileOf(MANOS, 2), withSide(withSide(listingPage(48, pagerOf(MANOS, 2, 3)), { manos: 'true' }), {}), /la fila del listado en la barra lateral lleva ningún aria-current; en la página 2 lleva "true"/],
  ];
  for (const [file, html, expected] of cases) {
    const problems = await pagerProblems({ ...good(), [file]: html });
    assert.equal(problems.length, 1, `${file}: ${problems.map(problem => problem.message).join(' | ')}`);
    assert.match(problems[0].message, expected, file);
    assert.equal(problems[0].file, file);
  }
});

// Desde la página 2, el bloque de título dice en qué página está con la misma frase que el paginador: en un celular
// la ruta no muestra su último elemento.
test('R-PAGINA-01: desde la página 2, el bloque de título lleva la frase del paginador', async () => {
  // La página 2 con su frase sacada del bloque de título: el mismo párrafo, justo después de la sección.
  const inside = listingPage(48, pagerOf(MANOS, 2, 3));
  const headOutside = inside.replace(/(<div class="page-head__side span-4">.*?<\/div><\/div>)(<\/section>)/, '$2$1');
  assert.notEqual(headOutside, inside);
  assert.match(headOutside, /<\/section><div class="page-head__side span-4"><div class="page-head__intro"><p class="t-lead">Página 2 de 3 · productos 49 a 96 de 97<\/p>/);
  const cases = [
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3), { head: null }), /el bloque de título de la página 2 no lleva la frase del paginador \(«Página 2 de 3 · productos 49 a 96 de 97»\)/],
    [fileOf(MANOS, 3), listingPage(1, pagerOf(MANOS, 3, 3), { head: 'Página 2 de 3 · productos 49 a 96 de 97' }), /el bloque de título de la página 3 no lleva la frase del paginador \(«Página 3 de 3 · producto 97 de 97»\)/],
    [fileOf(MANOS, 2), page({}, `<h1>Protección de manos</h1><section class="catalog-body__results">${gridOf(48)}${pagerOf(MANOS, 2, 3)}</section>`), /el bloque de título de la página 2 no lleva la frase del paginador/],
    // La frase correcta, pero fuera del bloque de título.
    [fileOf(MANOS, 2), headOutside, /el bloque de título de la página 2 no lleva la frase del paginador \(«Página 2 de 3 · productos 49 a 96 de 97»\)/],
    // Solo el paginador se equivoca (el bloque de título dice la frase que corresponde): un problema, el del paginador.
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3, { status: 'Página 2 de 3 · productos 49 a 96 de 96' }), { head: 'Página 2 de 3 · productos 49 a 96 de 97' }), /la frase del paginador dice «Página 2 de 3 · productos 49 a 96 de 96» y debe decir «Página 2 de 3 · productos 49 a 96 de 97»/],
    // El paginador y el bloque de título dicen la misma frase equivocada: un problema de cada uno.
    [fileOf(MANOS, 2), listingPage(48, pagerOf(MANOS, 2, 3, { status: 'Página 2 de 3 · productos 49 a 96 de 96' })), /la frase del paginador dice «Página 2 de 3 · productos 49 a 96 de 96» y debe decir «Página 2 de 3 · productos 49 a 96 de 97»/, 2],
  ];
  for (const [file, html, expected, count = 1] of cases) {
    const problems = await pagerProblems({ ...manosListing(), [file]: html });
    assert.equal(problems.length, count, `${file}: ${problems.map(problem => problem.message).join(' | ')}`);
    assert.match(problems[0].message, expected, file);
    assert.equal(problems[0].file, file);
    if (count === 2) assert.match(problems[1].message, /el bloque de título de la página 2 no lleva la frase del paginador \(«Página 2 de 3 · productos 49 a 96 de 97»\)/, file);
  }
  // La página 1 no la necesita.
  assert.deepEqual(await pagerProblems({ ...manosListing(), [fileOf(MANOS, 1)]: listingPage(48, pagerOf(MANOS, 1, 3), { head: null }) }), []);
});

// ---------------------------------------------------------------------------------------------------
// V-06: una tarjeta sin código (un producto importado sin código propio) lleva la marca sola
// ---------------------------------------------------------------------------------------------------

test('V-06: una tarjeta sin código lleva la marca sola; un separador sin código después, o un código vacío, fallan', async () => {
  // Como la escribe ProductCard con `code: ''`: la marca sola, sin separador ni elemento de código.
  assert.deepEqual(await check({ 'catalogo/index.html': page({}, card('Marca de ejemplo')) }, { ids: ['V-06'] }), []);
  const bad = [
    // Lo que escribía ProductCard con un código vacío: el separador y un elemento de código sin texto.
    'Marca de ejemplo<span class="sep" aria-hidden="true">&nbsp;·</span> <span class="t-code"></span>',
    'Marca de ejemplo<span class="sep" aria-hidden="true">&nbsp;·</span> <span class="t-code"> </span>',
    'Marca de ejemplo<span class="sep" aria-hidden="true">&nbsp;·</span>',
    'Marca de ejemplo <span class="t-code"></span>',
  ];
  for (const meta of bad) {
    const problems = await check({ 'catalogo/index.html': page({}, card(meta)) }, { ids: ['V-06'] });
    assert.equal(problems.length, 1, meta);
    assert.match(problems[0].message, /sin código/, meta);
  }
});

test('el resumen escribe cada cuenta con la coma de los miles desde 1,000, como el sitio', async () => {
  const pages = Object.fromEntries(Array.from({ length: 1000 }, (_, index) => [`p/${index}/index.html`, page({ marks: { logo: 'page' } })]));
  const many = await makeTree({ 'index.html': page({ marks: { logo: 'page' } }), '_astro/sitio.css': STYLE, ...pages });
  try {
    const run = spawnSync(process.execPath, ['scripts/check-markup.mjs', many, '--preview'], { cwd: ROOT, encoding: 'utf8' });
    // Las mil páginas interiores marcan el logotipo como página actual (U-05): mil problemas.
    assert.equal(run.status, 1);
    assert.match(run.stdout, /^Marcado · .+ · modo vista previa: 1,001 páginas HTML, 1 hojas de estilo, \d+ comprobaciones \(.+\), 1,000 problemas\.$/m);
  } finally {
    await removeTree(many);
  }
});
