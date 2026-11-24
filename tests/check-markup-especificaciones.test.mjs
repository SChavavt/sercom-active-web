import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CHECKS, checkMarkup } from '../scripts/check-markup.mjs';
import { makeTree, removeTree, ROOT } from './helpers.mjs';

// La comprobación del bloque «Especificaciones» de una ficha (R-ESPEC-01) de scripts/check-markup.mjs: cada fila lleva
// un nombre y un valor con texto, el bloque no va vacío y su título no va sin su lista ni la lista sin su título.
// Páginas sintéticas, solo de prueba.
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

// El bloque como lo imprime la ficha, con lo que se le pida quitar: la sección, su título, la lista y la nota.
const parts = ({ section = true, title = true, list = '<dl class="producto__specs">' + row('Material', 'Nylon') + '</dl>' } = {}) => {
  const inner = `${title ? '<h2 class="producto__part-title t-h3" id="especificaciones-title">Especificaciones</h2>' : ''}${list}`
    + '<p class="note"><span>Según la información publicada por el fabricante.</span></p>';
  const wrapped = section ? `<section class="producto__part" aria-labelledby="especificaciones-title">${inner}</section>` : `<div class="producto__part">${inner}</div>`;
  return `<section class="producto grid12"><div class="producto__body span-5">${wrapped}</div></section>`;
};

test('el título «Especificaciones» y su nota sin la lista es un problema: el bloque va completo o no va', async () => {
  // La ficha sin su <dl>: queda el título y la nota.
  assert.deepEqual(await messages(parts({ list: '' })), ['el bloque «Especificaciones» (<section.producto__part>) lleva el título y no su lista (dl.producto__specs): un producto sin especificaciones no imprime el bloque, y uno con ellas las imprime debajo del título']);
  // Sin la sección: el bloque es el elemento donde está el título.
  assert.deepEqual(await messages(parts({ section: false, list: '' })), ['el bloque «Especificaciones» (<div.producto__part>) lleva el título y no su lista (dl.producto__specs): un producto sin especificaciones no imprime el bloque, y uno con ellas las imprime debajo del título']);
  // Las filas sin su <dl.producto__specs> no son la lista.
  assert.deepEqual(await messages(parts({ list: row('Material', 'Nylon') })), ['el bloque «Especificaciones» (<section.producto__part>) lleva el título y no su lista (dl.producto__specs): un producto sin especificaciones no imprime el bloque, y uno con ellas las imprime debajo del título']);
  // Con la lista vacía falla por las filas, una sola vez (la prueba de arriba con `block()`).
  assert.deepEqual(await messages(parts({ list: '<dl class="producto__specs"></dl>' })), ['el bloque «Especificaciones» (<dl.producto__specs>) no tiene filas: un producto sin especificaciones no lo imprime']);
  // El bloque completo, también sin la sección (título y lista juntos), pasa.
  assert.deepEqual(await messages(parts()), []);
  assert.deepEqual(await messages(parts({ section: false })), []);
  // La página de un producto sin el bloque, también.
  assert.deepEqual(await messages('<section class="producto grid12"><div class="producto__body span-5"><section class="producto__part" aria-labelledby="normas-title"><h2 id="normas-title">Normas</h2></section></div></section>'), []);
});

test('la lista de especificaciones sin su título es un problema: la ficha solo la imprime debajo de él', async () => {
  const alone = 'la lista de especificaciones (<dl.producto__specs>) va sin el título «Especificaciones» (#especificaciones-title) en su bloque: la ficha la imprime solo debajo de ese título';
  // Sin el título, en la sección que lo nombra o fuera de toda sección.
  assert.deepEqual(await messages(parts({ title: false })), [alone]);
  assert.deepEqual(await messages(parts({ title: false, section: false })), [alone]);
  // Con el título en otro bloque: la lista de este no lo lleva.
  assert.deepEqual(await messages(`${parts({ list: '' })}${parts({ title: false })}`), [
    'el bloque «Especificaciones» (<section.producto__part>) lleva el título y no su lista (dl.producto__specs): un producto sin especificaciones no imprime el bloque, y uno con ellas las imprime debajo del título',
    alone,
  ]);
});
