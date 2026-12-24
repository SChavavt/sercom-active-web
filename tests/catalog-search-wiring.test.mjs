// Lo que el script de la búsqueda del catálogo conecta en el navegador y que ninguna prueba de una función ve: la
// revisión lee la fuente de CatalogSearch.astro sin comentarios. Las sondas del navegador lo miden; esto impide que
// una edición lo quite sin que falle nada en la integración continua.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from './helpers.mjs';

const source = (await readText('src/components/CatalogSearch.astro'))
  .replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`)|(^|\s)\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(^|\s)\/\/.*$/gm,
    (_match, string, beforeBlock, beforeLine) => string ?? beforeBlock ?? beforeLine ?? '');

test('el índice se lee con el número de productos que dice la página: uno más corto o vacío es una falla', () => {
  assert.match(source, /dataset\.catalogTotal/);
  assert.match(source, /parseCatalogIndex\(\s*\w+\s*,\s*\{\s*count:\s*indexTotal\s*\}\s*\)/);
});

test('el índice que llega mientras se escribe espera, como una tecla, a que pasen 150 ms sin teclas', () => {
  assert.match(source, /if\s*\(\s*typing\s*===\s*0\s*\)\s*apply\(/);
});

test('cada vez que se llenan los resultados, la caché de tarjetas se recorta', () => {
  assert.match(source, /trimCards\(\s*built\s*,[^;]*CARD_CACHE_SPARE\s*\)/);
});

test('el modo de la página (listado o resultados) pone las marcas de ubicación', () => {
  assert.match(source, /function writeLocation\(/);
  assert.match(source, /\bwriteLocation\(\s*resultsMode\s*\)/);
});

test('por debajo de 1100 px, enviar la búsqueda cierra el teclado y lleva a la línea de resultados; llegar con una búsqueda, también, y volver no', () => {
  const submit = source.match(/form\.addEventListener\('submit'[\s\S]*?\n {4}\}\);/)?.[0] ?? '';
  assert.match(submit, /apply\(\);\s*if \(!wide\.matches && shownState\(\)\) \{\s*input\.blur\(\);\s*bringIntoView\('line'\);/);
  // `returning`: la entrada del historial trae su desplazamiento (Atrás, Adelante o recargar).
  assert.match(source, /const returning = pendingScroll !== null;\s*apply\(\);\s*if \(!wide\.matches && !returning && shownState\(\) && window\.scrollY === 0\) bringIntoView\('line'\);/);
  // Sin el índice todavía se repite al llegar, y quien se mueve por su cuenta manda.
  assert.match(source, /if \(awaited\) bringIntoView\(awaited\);/);
  assert.match(source, /\['wheel', 'touchmove', 'keydown', 'input'\]\) window\.addEventListener\(type, \(\) => \{ awaited = null; \}/);
});

test('marcar una casilla lleva al principio de los productos desde 1100 px; por debajo, «Ver N resultados» cierra la lista y lleva ahí con el foco', () => {
  assert.match(source, /box\.addEventListener\('change', \(\) => \{\s*apply\(\);\s*if \(wide\.matches\) showAreaStart\(\);/);
  assert.match(source, /setOpen\(toggle, false\);\s*\(results && !results\.hidden \? results : toggle\)\.focus\(\{ preventScroll: true \}\);\s*bringIntoView\('line'\);/);
  // El número es el de los resultados que se muestran, y sin resultados que ver la fila está oculta.
  assert.match(source, /shownCount = matched\.length;/);
  assert.match(source, /row\.hidden = shownCount === null \|\| toggle\.getAttribute\('aria-expanded'\) !== 'true';/);
});

test('ningún desplazamiento del catálogo se anima: vale también con prefers-reduced-motion', () => {
  assert.doesNotMatch(source, /behavior:\s*'smooth'/);
});
