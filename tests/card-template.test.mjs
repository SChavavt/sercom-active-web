// La caché de las tarjetas de los resultados del catálogo (`trimCards`, src/lib/card-template.mjs): las tarjetas en
// pantalla y, como mucho, un número fijo de otras, las usadas más recientemente. Lo que arma `fillCard` lo prueba la
// revisión del marcado (tests/check-markup-tarjetas.test.mjs, R-TARJETA-02).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_CACHE_SPARE, trimCards } from '../src/lib/card-template.mjs';

const ids = (from, to) => Array.from({ length: to - from }, (_, index) => `p${from + index}`);
const cacheOf = keys => new Map(keys.map(key => [key, { key }]));

test('la caché guarda las tarjetas en pantalla y, de las demás, solo las usadas más recientemente, hasta el número fijo', () => {
  assert.equal(CARD_CACHE_SPARE, 96);
  // 200 tarjetas armadas, en orden de uso: p0 la más vieja. En pantalla, 48 de las más viejas.
  const cache = cacheOf(ids(0, 200));
  const shown = ids(0, 48);
  const objects = shown.map(key => cache.get(key));
  trimCards(cache, shown, 96);
  assert.equal(cache.size, 48 + 96);
  // Las de pantalla siguen, con el mismo nodo, y son ahora las más recientes (al final).
  assert.deepEqual(shown.map(key => cache.get(key)), objects);
  assert.deepEqual([...cache.keys()].slice(-48), shown);
  // De las demás quedan las 96 usadas más recientemente: p104 a p199.
  assert.deepEqual([...cache.keys()].slice(0, 96), ids(104, 200));
});

test('con menos tarjetas que el límite no quita nada; con cero de sobra quedan solo las de pantalla', () => {
  const cache = cacheOf(ids(0, 100));
  trimCards(cache, ids(90, 100), 96);
  assert.equal(cache.size, 100);
  trimCards(cache, ids(90, 100), 0);
  assert.deepEqual([...cache.keys()], ids(90, 100));
  // Una tarjeta en pantalla que no está en la caché no cuenta ni falla.
  trimCards(cache, ['otra', ...ids(90, 92)], 0);
  assert.deepEqual([...cache.keys()].sort(), ids(90, 92).sort());
});

test('50 búsquedas distintas de 48 tarjetas: la caché nunca pasa de las de pantalla más el número fijo', () => {
  const cache = new Map();
  let largest = 0;
  for (let query = 0; query < 50; query++) {
    const shown = ids(query * 40, query * 40 + 48);
    for (const key of shown) if (!cache.has(key)) cache.set(key, { key });
    trimCards(cache, shown, CARD_CACHE_SPARE);
    largest = Math.max(largest, cache.size);
    for (const key of shown) assert.ok(cache.has(key), `búsqueda ${query}: ${key} está en pantalla`);
  }
  assert.equal(largest, 48 + CARD_CACHE_SPARE);
});
