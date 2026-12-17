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
