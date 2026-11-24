import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CHECKS, checkMarkup } from '../scripts/check-markup.mjs';
import { makeTree, removeTree, ROOT } from './helpers.mjs';

// La comprobación del bloque «Especificaciones» de una ficha (R-ESPEC-01) de scripts/check-markup.mjs: cada fila lleva
// un nombre y un valor con texto, y el bloque no va vacío. Páginas sintéticas, solo de prueba.
const SPEC_CHECKS = CHECKS.filter(check => check.id === 'R-ESPEC-01');

const doc = (title, body) => `<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><title>${title} · Sercom Active</title></head><body>`
  + `<div class="sheet"><main id="contenido">${body}</main></div></body></html>`;
// Lo que imprime src/pages/productos/[id].astro: cada fila, un grupo con su nombre (<dt>) y su valor (<dd>).
const row = (name, value) => `<div class="producto__spec"><dt class="producto__spec-name">${name}</dt><dd class="producto__spec-value">${value}</dd></div>`;
const block = (...rows) => '<section class="producto grid12"><div class="producto__body span-5"><section class="producto__part" aria-labelledby="especificaciones-title">'
  + `<h2 class="producto__part-title t-h3" id="especificaciones-title">Especificaciones</h2><dl class="producto__specs">${rows.join('')}</dl>`
  + '<p class="note"><span>Según la información publicada por el fabricante.</span></p></section></div></section>';

async function check(files) {
  const directory = await makeTree({ 'index.html': doc('Inicio', '<h1>Inicio</h1>'), ...files });
  try {
    return (await checkMarkup(directory, { checks: SPEC_CHECKS })).problems;
  } finally {
    await removeTree(directory);
  }
}
const ficha = html => check({ 'productos/guante-ficticio/index.html': doc('Guante ficticio', html) });
const messages = async html => (await ficha(html)).map(problem => problem.message);

test('la comprobación de las especificaciones está en CHECKS, documentada en el script', async () => {
  assert.deepEqual(SPEC_CHECKS.map(entry => entry.id), ['R-ESPEC-01']);
  assert.ok(SPEC_CHECKS[0].title.length > 40);
  const source = await readFile(join(ROOT, 'scripts', 'check-markup.mjs'), 'utf8');
  assert.match(source, /\/\/ R-ESPEC-01 · /);
});

test('filas con nombre y valor, o una ficha sin el bloque, no son un problema', async () => {
  assert.deepEqual(await ficha(block(row('Material', 'Nylon'), row('Capacidad', '140 kg / 310 lbs'))), []);
  assert.deepEqual(await ficha(block(row('Material', '<span>Banda de nylon</span> de 20 mm'))), []);
  assert.deepEqual(await ficha('<section class="producto grid12"><div class="producto__body span-5"><p>Sin especificaciones</p></div></section>'), []);
  // Una página que no es de producto no se revisa.
  assert.deepEqual(await check({ 'catalogo/index.html': doc('Catálogo', block()) }), []);
});

test('una fila sin nombre o sin valor es un problema, con su posición', async () => {
  assert.deepEqual(await messages(block(row('Material', 'Nylon'), row('', '20 mm'))), ['la fila 2 de «Especificaciones» no tiene nombre (dt): cada fila lleva el nombre y el valor que publica el fabricante']);
  assert.deepEqual(await messages(block(row('Material', ' '))), ['la fila 1 de «Especificaciones», «Material», no tiene valor (dd): cada fila lleva el nombre y el valor que publica el fabricante']);
  assert.deepEqual(await messages(block(row('Material', '<span aria-hidden="true">Nylon</span>'))), ['la fila 1 de «Especificaciones», «Material», no tiene valor (dd): cada fila lleva el nombre y el valor que publica el fabricante']);
  // Una fila sin su <dt> o sin su <dd>.
  assert.deepEqual(await messages(block('<div class="producto__spec"><dt class="producto__spec-name">Material</dt></div>')), ['la fila 1 de «Especificaciones», «Material», no tiene valor (dd): cada fila lleva el nombre y el valor que publica el fabricante']);
});

test('un bloque sin filas es un problema: sin especificaciones, la ficha no lo imprime', async () => {
  assert.deepEqual(await messages(block()), ['el bloque «Especificaciones» (<dl.producto__specs>) no tiene filas: un producto sin especificaciones no lo imprime']);
});
